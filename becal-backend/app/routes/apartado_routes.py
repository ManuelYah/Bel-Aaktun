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

MAX_PIEZAS_POR_APARTADO = 20

apartado_bp = Blueprint('apartado_bp', __name__)


@apartado_bp.route('/apartados', methods=['POST', 'OPTIONS'])
def crear_apartado():
    """
    Crear una solicitud de apartado de producto artesanal
    ---
    tags:
      - Apartados
    consumes:
      - application/json
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - producto_id
            - taller_id
            - nombre_cliente
            - email_cliente
          properties:
            producto_id:
              type: integer
              example: 3
            taller_id:
              type: integer
              example: 1
            nombre_cliente:
              type: string
              example: "Luis Dzib"
            email_cliente:
              type: string
              example: "luis@ejemplo.com"
            telefono_cliente:
              type: string
              example: "9997654321"
            cantidad:
              type: integer
              example: 2
    responses:
      201:
        description: Apartado creado con éxito, folio APT generado y correo enviado
      500:
        description: Error interno del servidor
    """
    if request.method == 'OPTIONS':
        return jsonify({'status': 'ok'}), 200

    data = request.get_json(silent=True) or {}

    # Campo trampa: las personas no lo ven; si viene lleno es un bot.
    if (data.get('website') or '').strip():
        return jsonify({'message': 'Producto apartado con éxito', 'folio': 'APT-0000'}), 201

    cfg = current_app.config
    ip = ip_de_la_peticion()
    if limite_solicitudes.bloqueado(ip, cfg['SOLICITUDES_MAX_POR_HORA'], 3600):
        return jsonify({'error': 'Has enviado muchas solicitudes seguidas. Intenta de nuevo más tarde.'}), 429

    nombre = (data.get('nombre_cliente') or '').strip()
    email = (data.get('email_cliente') or '').strip()
    telefono = (data.get('telefono_cliente') or '').strip()
    if not 2 <= len(nombre) <= 120:
        return jsonify({'error': 'Escribe tu nombre completo.'}), 400
    if email and not email_valido(email):
        return jsonify({'error': 'El correo electrónico no es válido.'}), 400
    if len(telefono) > 30 or sum(c.isdigit() for c in telefono) < 7:
        return jsonify({'error': 'Escribe un teléfono válido para que el taller te contacte.'}), 400
    try:
        cantidad = int(data.get('cantidad', 1))
        producto_id = int(data.get('producto_id'))
    except (TypeError, ValueError):
        return jsonify({'error': 'Datos del apartado no válidos.'}), 400
    if not 1 <= cantidad <= MAX_PIEZAS_POR_APARTADO:
        return jsonify({'error': f'Puedes apartar de 1 a {MAX_PIEZAS_POR_APARTADO} piezas.'}), 400

    conn = None
    try:
        conn = get_db_connection(cfg)
        with conn.cursor() as cursor:
            # El taller sale del producto, no de lo que mande el navegador.
            cursor.execute("""
                SELECT p.nombre_pieza, p.artesano_id, COALESCE(a.nombre_taller, 'Taller Artesanal') AS nombre_taller
                FROM productos p
                LEFT JOIN artesanias a ON p.artesano_id = a.id
                WHERE p.id = %s
            """, (producto_id,))
            info_prod = cursor.fetchone()
            if not info_prod:
                return jsonify({'error': 'El producto ya no está disponible.'}), 404

            cursor.execute(
                """
                INSERT INTO apartados (producto_id, taller_id, nombre_cliente, email_cliente, telefono_cliente, cantidad, estado)
                VALUES (%s, %s, %s, %s, %s, %s, 'Pendiente')
                """,
                (producto_id, info_prod['artesano_id'], nombre, email or None, telefono, cantidad),
            )
            conn.commit()
            apartado_id = cursor.lastrowid
            folio = generar_folio("APT", apartado_id)
            nombre_pieza = info_prod.get('nombre_pieza') or 'Pieza Artesanal'
            nombre_taller = info_prod.get('nombre_taller') or 'Taller Artesanal'

            avisar_artesano(
                cursor, info_prod['artesano_id'],
                f"Nuevo apartado {folio}: {nombre_pieza}",
                "Un visitante quiere apartar una de tus piezas:",
                {
                    'Folio': folio,
                    'Pieza': nombre_pieza,
                    'Cantidad': cantidad,
                    'Cliente': nombre,
                    'Correo': email,
                    'Teléfono': telefono,
                },
            )
        limite_solicitudes.registrar(ip)

        if email:
            try:
                msg = Message(
                    subject=f"Confirmación de Solicitud de Apartado - Folio: {folio}",
                    recipients=[email]
                )
                msg.html = f"""
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
                    <h2 style="color: #c85a32; text-align: center;">Bel-Aaktun: Ruta de las Cuevas</h2>
                    <hr style="border: 0; border-top: 1px solid #eee;">
                    <p>Hola <strong>{escape(nombre)}</strong>,</p>
                    <p>¡Tu solicitud de apartado se ha registrado con éxito en nuestro sistema!</p>
                    <div style="background-color: #f9f8f5; padding: 15px; border-radius: 6px; margin: 15px 0;">
                        <p style="margin: 5px 0;"><strong>Número de Folio:</strong> <span style="color: #c85a32; font-size: 1.1em; font-weight: bold;">{folio}</span></p>
                        <p style="margin: 5px 0;"><strong>Producto:</strong> {escape(nombre_pieza)}</p>
                        <p style="margin: 5px 0;"><strong>Cantidad:</strong> {cantidad} pieza(s)</p>
                        <p style="margin: 5px 0;"><strong>Taller:</strong> {escape(nombre_taller)}</p>
                    </div>
                    <p><strong>Estado:</strong> <span style="background-color: #fff3cd; color: #856404; padding: 3px 8px; border-radius: 4px; font-weight: bold;">Pendiente de Revisión</span></p>
                    <p>Si necesitas cancelar, hazlo desde «Consultar mi estatus» en el sitio.</p>
                    <hr style="border: 0; border-top: 1px solid #eee;">
                </div>
                """
                mail.send(msg)
            except Exception as mail_err:
                current_app.logger.error("Error enviando correo de apartado: %s", mail_err)

        return jsonify({'message': 'Producto apartado con éxito', 'folio': folio}), 201
    except Exception as e:
        current_app.logger.error("Error creando apartado: %s", e)
        return jsonify({'error': 'Error interno del servidor'}), 500
    finally:
        if conn:
            conn.close()


@apartado_bp.route('/apartados/taller/<int:taller_id>', methods=['GET', 'OPTIONS'])
@login_required
def obtener_apartados_taller(taller_id):
    """
    Obtener apartados filtrados por taller
    ---
    tags:
      - Apartados
    parameters:
      - name: taller_id
        in: path
        type: integer
        required: true
        description: ID del taller
    responses:
      200:
        description: Listado de apartados del taller indicado
      500:
        description: Error al consultar los apartados por taller
    """
    if request.method == 'OPTIONS':
        return jsonify({'status': 'ok'}), 200
    if not puede_gestionar_taller(g.usuario, taller_id):
        return sin_permiso_sobre_taller()
    try:
        conn = get_db_connection(current_app.config)
        with conn.cursor() as cursor:
            sql = """
                SELECT a.id, a.producto_id, a.taller_id, a.nombre_cliente, a.email_cliente, 
                       a.telefono_cliente, a.cantidad, a.estado, a.respuesta_artesano,
                       a.fecha_creacion, p.nombre_pieza
                FROM apartados a
                LEFT JOIN productos p ON a.producto_id = p.id
                WHERE a.taller_id = %s
                ORDER BY a.id DESC
            """
            cursor.execute(sql, (taller_id,))
            data = cursor.fetchall()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        current_app.logger.error("Error obteniendo apartados: %s", e)
        return jsonify({'error': 'Error interno del servidor'}), 500


@apartado_bp.route('/apartados/<int:apartado_id>', methods=['PATCH', 'DELETE', 'OPTIONS'])
@login_required
def gestionar_apartado(apartado_id):
    """
    Actualizar estado/respuesta o eliminar un apartado por su ID
    ---
    tags:
      - Apartados
    consumes:
      - application/json
    parameters:
      - name: apartado_id
        in: path
        type: integer
        required: true
        description: ID del apartado
      - in: body
        name: body
        required: false
        description: Campos para actualizar en PATCH (estado y respuesta_artesano)
        schema:
          type: object
          properties:
            estado:
              type: string
              example: "Confirmado"
            respuesta_artesano:
              type: string
              example: "Tu pieza está lista para recoger en el taller."
    responses:
      200:
        description: Apartado actualizado (PATCH) o eliminado (DELETE) con éxito
      500:
        description: Error al actualizar o eliminar el apartado
    """
    if request.method == 'OPTIONS':
        return jsonify({'status': 'ok'}), 200

    # Solo el dueño del taller (o un administrador) puede tocar este apartado.
    conn_check = get_db_connection(current_app.config)
    try:
        with conn_check.cursor() as cursor:
            cursor.execute(
                "SELECT ap.taller_id, ap.nombre_cliente, ap.email_cliente, ap.estado, a.nombre_taller "
                "FROM apartados ap LEFT JOIN artesanias a ON a.id = ap.taller_id WHERE ap.id = %s",
                (apartado_id,),
            )
            fila = cursor.fetchone()
    finally:
        conn_check.close()
    if not fila:
        return jsonify({'error': 'Apartado no encontrado'}), 404
    if not puede_gestionar_taller(g.usuario, fila['taller_id']):
        return sin_permiso_sobre_taller()

    if request.method == 'PATCH':
        data = request.get_json() or {}
        nuevo_estado = data.get('estado', 'Revisado')
        respuesta = data.get('respuesta_artesano', '')
        try:
            conn = get_db_connection(current_app.config)
            with conn.cursor() as cursor:
                sql = """
                    UPDATE apartados 
                    SET estado = %s, respuesta_artesano = %s 
                    WHERE id = %s
                """
                cursor.execute(sql, (nuevo_estado, respuesta, apartado_id))
                conn.commit()
            conn.close()
            # Aviso automático al cliente (además del WhatsApp/correo manual del panel).
            if data.get('notificar', True) and (nuevo_estado or '').lower() != (fila.get('estado') or '').lower():
                avisar_respuesta_al_visitante(
                    fila.get('email_cliente'), fila.get('nombre_cliente'), 'apartado',
                    generar_folio('APT', apartado_id), nuevo_estado, respuesta, fila.get('nombre_taller'),
                )
            return jsonify({'message': 'Apartado actualizado con éxito'}), 200
        except Exception as e:
            current_app.logger.error("Error actualizando apartado: %s", e)
            return jsonify({'error': 'Error interno del servidor'}), 500

    elif request.method == 'DELETE':
        try:
            conn = get_db_connection(current_app.config)
            with conn.cursor() as cursor:
                cursor.execute("DELETE FROM apartados WHERE id = %s", (apartado_id,))
                conn.commit()
            conn.close()
            return jsonify({'message': 'Apartado eliminado'}), 200
        except Exception as e:
            current_app.logger.error("Error eliminando apartado: %s", e)
            return jsonify({'error': 'Error interno del servidor'}), 500