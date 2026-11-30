from datetime import date, datetime, time, timedelta
from html import escape

from flask import Blueprint, request, jsonify, current_app
from flask_mail import Message
from app.extensions import mail, get_db_connection
from app.models import generar_folio
from app.notificaciones import avisar_artesano, avisar_respuesta_al_visitante
from app.security import (
    login_required, puede_gestionar_taller, sin_permiso_sobre_taller, ROL_ADMIN, limite_solicitudes,
)
from app.utils import email_valido, ip_de_la_peticion
from flask import g

MAX_PERSONAS_POR_RESERVA = 15
HORA_APERTURA = time(8, 0)
HORA_CIERRE = time(20, 0)

reserva_bp = Blueprint('reserva_bp', __name__)


@reserva_bp.route('/reservas', methods=['GET', 'POST', 'OPTIONS'])
def handle_reservas():
    """
    Listar o crear reservas de visitas a talleres/cuevas
    ---
    tags:
      - Reservas
    consumes:
      - application/json
    parameters:
      - name: taller_id
        in: query
        type: integer
        required: false
        description: Filtra las reservas por ID de taller (solo aplica en GET)
      - in: body
        name: body
        required: false
        description: Requerido en POST para crear una nueva reserva
        schema:
          type: object
          required:
            - nombre_visitante
            - email_visitante
            - fecha_reserva
          properties:
            taller_id:
              type: integer
              example: 4
            nombre_visitante:
              type: string
              example: "Ana Méndez"
            email_visitante:
              type: string
              example: "ana@ejemplo.com"
            telefono_visitante:
              type: string
              example: "9991234567"
            numero_personas:
              type: integer
              example: 3
            fecha_reserva:
              type: string
              example: "2026-12-05"
            hora_reserva:
              type: string
              example: "10:00"
    responses:
      200:
        description: Lista de reservas obtenida correctamente (GET)
      201:
        description: Reserva creada con éxito, folio generado y correo enviado (POST)
      500:
        description: Error interno del servidor
    """
    if request.method == 'OPTIONS':
        return jsonify({'status': 'ok'}), 200

    if request.method == 'GET':
        # Listar reservas expone datos personales: requiere sesión.
        from app.security import usuario_de_la_peticion
        usuario = usuario_de_la_peticion()
        if not usuario:
            return jsonify({'error': 'Sesión no válida o expirada. Inicia sesión de nuevo.'}), 401
        taller_id = request.args.get('taller_id')
        if (usuario.get('rol') or '') != ROL_ADMIN:
            # Un artesano solo ve las reservas de su propio taller.
            if taller_id and not puede_gestionar_taller(usuario, taller_id):
                return sin_permiso_sobre_taller()
            taller_id = usuario.get('taller_id')
            if taller_id is None:
                return sin_permiso_sobre_taller()
        try:
            conn = get_db_connection(current_app.config)
            with conn.cursor() as cursor:
                sql = """
                    SELECT id, taller_id, nombre_visitante, email_visitante, 
                           telefono_visitante, numero_personas, fecha_reserva, 
                           hora_reserva, estado, respuesta_artesano
                    FROM reservas
                """
                if taller_id:
                    sql += " WHERE taller_id = %s ORDER BY id DESC"
                    cursor.execute(sql, (taller_id,))
                else:
                    sql += " ORDER BY id DESC"
                    cursor.execute(sql)
                data = cursor.fetchall()
            conn.close()
            return jsonify(data), 200
        except Exception as e:
            current_app.logger.error("Error obteniendo reservas: %s", e)
            return jsonify({'error': 'Error interno del servidor'}), 500

    elif request.method == 'POST':
        data = request.get_json(silent=True) or {}

        # Campo trampa: las personas no lo ven; si viene lleno es un bot.
        if (data.get('website') or '').strip():
            return jsonify({'message': 'Reserva creada', 'folio': 'RES-0000'}), 201

        cfg = current_app.config
        ip = ip_de_la_peticion()
        if limite_solicitudes.bloqueado(ip, cfg['SOLICITUDES_MAX_POR_HORA'], 3600):
            return jsonify({'error': 'Has enviado muchas solicitudes seguidas. Intenta de nuevo más tarde.'}), 429

        datos, error = validar_reserva(data)
        if error:
            return jsonify({'error': error}), 400

        conn = None
        try:
            conn = get_db_connection(cfg)
            with conn.cursor() as cursor:
                cursor.execute("SELECT nombre_taller FROM artesanias WHERE id = %s", (datos['taller_id'],))
                taller_info = cursor.fetchone()
                if not taller_info:
                    return jsonify({'error': 'El taller seleccionado no existe.'}), 400

                activas = "LOWER(COALESCE(estado, '')) NOT IN ('cancelada', 'cancelado', 'rechazada', 'rechazado')"
                cursor.execute(
                    f"SELECT COUNT(*) AS n FROM reservas WHERE taller_id = %s AND LOWER(email_visitante) = %s "
                    f"AND fecha_reserva = %s AND hora_reserva = %s AND {activas}",
                    (datos['taller_id'], datos['email_visitante'].lower(), datos['fecha_reserva'], datos['hora_reserva']),
                )
                if cursor.fetchone()['n']:
                    return jsonify({'error': 'Ya tienes una reserva en ese taller para el mismo día y hora.'}), 409

                cursor.execute(
                    f"SELECT COALESCE(SUM(numero_personas), 0) AS ocupados FROM reservas "
                    f"WHERE taller_id = %s AND fecha_reserva = %s AND hora_reserva = %s AND {activas}",
                    (datos['taller_id'], datos['fecha_reserva'], datos['hora_reserva']),
                )
                ocupados = int(cursor.fetchone()['ocupados'] or 0)
                cupo = cfg['RESERVA_CUPO_POR_HORARIO']
                if ocupados + datos['numero_personas'] > cupo:
                    libres = max(cupo - ocupados, 0)
                    return jsonify({'error': (
                        f'Ese horario ya no tiene cupo para {datos["numero_personas"]} persona(s) '
                        f'(quedan {libres}). Elige otra hora o fecha.'
                    )}), 409

                cursor.execute(
                    """
                    INSERT INTO reservas (taller_id, nombre_visitante, email_visitante, telefono_visitante,
                                          numero_personas, fecha_reserva, hora_reserva, estado, respuesta_artesano)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, 'Pendiente', '')
                    """,
                    (datos['taller_id'], datos['nombre_visitante'], datos['email_visitante'],
                     datos['telefono_visitante'], datos['numero_personas'],
                     datos['fecha_reserva'], datos['hora_reserva']),
                )
                conn.commit()
                reserva_id = cursor.lastrowid
                folio = generar_folio("RES", reserva_id)
                nombre_taller = taller_info.get('nombre_taller') or 'Taller Artesanal'

                avisar_artesano(
                    cursor, datos['taller_id'],
                    f"Nueva reserva de visita {folio}",
                    "Tienes una nueva solicitud de visita a tu taller:",
                    {
                        'Folio': folio,
                        'Visitante': datos['nombre_visitante'],
                        'Correo': datos['email_visitante'],
                        'Teléfono': datos['telefono_visitante'],
                        'Fecha': datos['fecha_reserva'],
                        'Hora': datos['hora_reserva'],
                        'Personas': datos['numero_personas'],
                    },
                )
            limite_solicitudes.registrar(ip)

            try:
                msg = Message(
                    subject=f"Confirmación de Solicitud de Reserva - Folio: {folio}",
                    recipients=[datos['email_visitante']]
                )
                msg.html = f"""
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
                    <h2 style="color: #c85a32; text-align: center;">Bel-Aaktun: Ruta de las Cuevas</h2>
                    <hr style="border: 0; border-top: 1px solid #eee;">
                    <p>Hola <strong>{escape(datos['nombre_visitante'])}</strong>,</p>
                    <p>¡Tu solicitud de visita a la cueva/taller ha sido registrada con éxito!</p>

                    <div style="background-color: #f9f8f5; padding: 15px; border-radius: 6px; margin: 15px 0;">
                        <p style="margin: 5px 0;"><strong>Número de Folio:</strong> <span style="color: #c85a32; font-size: 1.1em; font-weight: bold;">{folio}</span></p>
                        <p style="margin: 5px 0;"><strong>Taller a Visitar:</strong> {escape(nombre_taller)}</p>
                        <p style="margin: 5px 0;"><strong>Fecha y Hora:</strong> {datos['fecha_reserva']} a las {datos['hora_reserva']} hrs</p>
                        <p style="margin: 5px 0;"><strong>Número de Personas:</strong> {datos['numero_personas']}</p>
                    </div>

                    <p><strong>Estado:</strong> <span style="background-color: #fff3cd; color: #856404; padding: 3px 8px; border-radius: 4px; font-weight: bold;">Pendiente de Confirmación</span></p>
                    <p>Si necesitas cancelar, hazlo desde «Consultar mi estatus» en el sitio.</p>
                    <hr style="border: 0; border-top: 1px solid #eee;">
                </div>
                """
                mail.send(msg)
            except Exception as mail_err:
                current_app.logger.error("Error enviando correo de reserva: %s", mail_err)

            return jsonify({'message': 'Reserva creada', 'folio': folio}), 201
        except Exception as e:
            current_app.logger.error("Error creando reserva: %s", e)
            return jsonify({'error': 'Error interno del servidor'}), 500
        finally:
            if conn:
                conn.close()


def validar_reserva(data):
    """Devuelve (datos_limpios, error)."""
    nombre = (data.get('nombre_visitante') or '').strip()
    email = (data.get('email_visitante') or '').strip()
    telefono = (data.get('telefono_visitante') or '').strip()

    if not 2 <= len(nombre) <= 100:
        return None, 'Escribe tu nombre completo.'
    if not email_valido(email):
        return None, 'El correo electrónico no es válido.'
    if telefono and (len(telefono) > 20 or sum(c.isdigit() for c in telefono) < 7):
        return None, 'El teléfono no es válido.'

    try:
        taller_id = int(data.get('taller_id'))
    except (TypeError, ValueError):
        return None, 'Selecciona un taller.'

    try:
        personas = int(data.get('numero_personas', 1))
    except (TypeError, ValueError):
        return None, 'El número de personas no es válido.'
    if not 1 <= personas <= MAX_PERSONAS_POR_RESERVA:
        return None, f'Puedes reservar de 1 a {MAX_PERSONAS_POR_RESERVA} personas.'

    try:
        fecha = datetime.strptime((data.get('fecha_reserva') or '').strip(), '%Y-%m-%d').date()
    except ValueError:
        return None, 'Selecciona una fecha válida.'
    hoy = date.today()
    if fecha < hoy:
        return None, 'La fecha de la visita ya pasó. Elige una fecha a partir de hoy.'
    if fecha > hoy + timedelta(days=365):
        return None, 'Solo se puede reservar con hasta un año de anticipación.'

    try:
        hora = datetime.strptime((data.get('hora_reserva') or '10:00').strip()[:5], '%H:%M').time()
    except ValueError:
        return None, 'Selecciona una hora válida.'
    if not HORA_APERTURA <= hora <= HORA_CIERRE:
        return None, 'Las visitas son de 8:00 a 20:00 hrs.'
    if fecha == hoy and hora <= datetime.now().time():
        return None, 'Esa hora ya pasó. Elige una hora más tarde.'

    return {
        'taller_id': taller_id,
        'nombre_visitante': nombre,
        'email_visitante': email,
        'telefono_visitante': telefono,
        'numero_personas': personas,
        'fecha_reserva': fecha.isoformat(),
        'hora_reserva': hora.strftime('%H:%M'),
    }, None


@reserva_bp.route('/reservas/taller/<int:taller_id>', methods=['GET', 'OPTIONS'])
@login_required
def reservas_por_taller(taller_id):
    """
    Obtener reservas filtradas por taller
    ---
    tags:
      - Reservas
    parameters:
      - name: taller_id
        in: path
        type: integer
        required: true
        description: ID del taller o artesanía
    responses:
      200:
        description: Listado de reservas del taller indicado
      500:
        description: Error al consultar las reservas por taller
    """
    if request.method == 'OPTIONS':
        return jsonify({'status': 'ok'}), 200
    if not puede_gestionar_taller(g.usuario, taller_id):
        return sin_permiso_sobre_taller()
    try:
        conn = get_db_connection(current_app.config)
        with conn.cursor() as cursor:
            sql = """
                SELECT id, taller_id, nombre_visitante, email_visitante, 
                       telefono_visitante, numero_personas, fecha_reserva, 
                       hora_reserva, estado, respuesta_artesano
                FROM reservas 
                WHERE taller_id = %s 
                ORDER BY id DESC
            """
            cursor.execute(sql, (taller_id,))
            data = cursor.fetchall()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        current_app.logger.error("Error en reservas por taller: %s", e)
        return jsonify({'error': 'Error interno del servidor'}), 500


@reserva_bp.route('/reservas/<int:reserva_id>', methods=['PATCH', 'DELETE', 'OPTIONS'])
@login_required
def gestionar_reserva(reserva_id):
    """
    Actualizar estado/respuesta o eliminar una reserva
    ---
    tags:
      - Reservas
    consumes:
      - application/json
    parameters:
      - name: reserva_id
        in: path
        type: integer
        required: true
        description: ID de la reserva
      - in: body
        name: body
        required: false
        description: Campos para actualizar en PATCH (estado y respuesta_artesano)
        schema:
          type: object
          properties:
            estado:
              type: string
              example: "Confirmada"
            respuesta_artesano:
              type: string
              example: "¡Te esperamos a las 10:00 hrs en la entrada principal!"
    responses:
      200:
        description: Reserva actualizada (PATCH) o eliminada (DELETE) con éxito
      500:
        description: Error al actualizar o eliminar la reserva
    """
    if request.method == 'OPTIONS':
        return jsonify({'status': 'ok'}), 200

    # Solo el dueño del taller (o un administrador) puede tocar esta reserva.
    conn_check = get_db_connection(current_app.config)
    try:
        with conn_check.cursor() as cursor:
            cursor.execute(
                "SELECT r.taller_id, r.nombre_visitante, r.email_visitante, r.estado, a.nombre_taller "
                "FROM reservas r LEFT JOIN artesanias a ON a.id = r.taller_id WHERE r.id = %s",
                (reserva_id,),
            )
            fila = cursor.fetchone()
    finally:
        conn_check.close()
    if not fila:
        return jsonify({'error': 'Reserva no encontrada'}), 404
    if not puede_gestionar_taller(g.usuario, fila['taller_id']):
        return sin_permiso_sobre_taller()

    if request.method == 'PATCH':
        data = request.get_json() or {}
        nuevo_estado = data.get('estado', 'Pendiente')
        respuesta = data.get('respuesta_artesano', '')
        try:
            conn = get_db_connection(current_app.config)
            with conn.cursor() as cursor:
                sql = """
                    UPDATE reservas 
                    SET estado = %s, respuesta_artesano = %s 
                    WHERE id = %s
                """
                cursor.execute(sql, (nuevo_estado, respuesta, reserva_id))
                conn.commit()
            conn.close()
            # Aviso automático al visitante (además del WhatsApp/correo manual del panel).
            if data.get('notificar', True) and (nuevo_estado or '').lower() != (fila.get('estado') or '').lower():
                avisar_respuesta_al_visitante(
                    fila.get('email_visitante'), fila.get('nombre_visitante'), 'reserva',
                    generar_folio('RES', reserva_id), nuevo_estado, respuesta, fila.get('nombre_taller'),
                )
            return jsonify({'message': 'Reserva actualizada con éxito'}), 200
        except Exception as e:
            current_app.logger.error("Error actualizando reserva: %s", e)
            return jsonify({'error': 'Error interno del servidor'}), 500

    elif request.method == 'DELETE':
        try:
            conn = get_db_connection(current_app.config)
            with conn.cursor() as cursor:
                cursor.execute("DELETE FROM reservas WHERE id = %s", (reserva_id,))
                conn.commit()
            conn.close()
            return jsonify({'message': 'Reserva eliminada'}), 200
        except Exception as e:
            current_app.logger.error("Error eliminando reserva: %s", e)
            return jsonify({'error': 'Error interno del servidor'}), 500