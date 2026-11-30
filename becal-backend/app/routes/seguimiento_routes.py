import re

from flask import Blueprint, request, jsonify, current_app
from app.extensions import get_db_connection
from app.models import generar_folio
from app.notificaciones import avisar_artesano

seguimiento_bp = Blueprint('seguimiento_bp', __name__)

_FOLIO_RE = re.compile(r"^#?\s*(RES|APT)[-_]?\s*0*(\d+)$", re.IGNORECASE)
# Quita espacios, guiones, paréntesis y "+" del teléfono guardado para comparar solo dígitos.
_TEL_SQL = "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE({col}, ' ', ''), '-', ''), '+', ''), '(', ''), ')', '')"


def _interpretar_folio(valor):
    """Devuelve ('RES' | 'APT', id) o None si no tiene forma de folio."""
    m = _FOLIO_RE.match((valor or '').strip())
    return (m.group(1).upper(), int(m.group(2))) if m else None


# ==========================================
# CONSULTAR ESTADO POR CORREO O TELÉFONO
# ==========================================
@seguimiento_bp.route('/seguimiento', methods=['POST', 'OPTIONS'])
def consultar_seguimiento():
    """
    Consultar estado de reservas y apartados por correo o teléfono
    ---
    tags:
      - Seguimiento
    consumes:
      - application/json
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - contacto
          properties:
            contacto:
              type: string
              description: Correo o teléfono con el que se hizo la reserva o el apartado
              example: "visitante@correo.com"
            folio:
              type: string
              description: Opcional. Limita el resultado a una solicitud (RES-7 o APT-3)
              example: "RES-7"
    responses:
      200:
        description: Coincidencias encontradas en reservas y/o apartados
      400:
        description: Falta el correo o teléfono
      404:
        description: No se encontraron registros
      500:
        description: Error interno del servidor
    """
    if request.method == 'OPTIONS':
        return jsonify({'status': 'ok'}), 200

    data = request.get_json(silent=True) or {}
    contacto = (data.get('contacto') or '').strip()
    folio_texto = (data.get('folio') or '').strip()

    # Un folio solo (sin correo ni teléfono) permitiría adivinar números y ver
    # datos de otras personas, así que siempre se pide el contacto.
    # Un número corto (p. ej. "7") tampoco puede ser un teléfono: probablemente es un folio.
    if not contacto or _interpretar_folio(contacto) or re.fullmatch(r'\d{1,6}', contacto):
        return jsonify({
            'error': 'Ingresa el correo o el teléfono con el que hiciste tu reserva o apartado. '
                     'Si quieres, agrega tu folio para ver solo esa solicitud.'
        }), 400

    folio = None
    if folio_texto:
        folio = _interpretar_folio(folio_texto)
        if not folio:
            return jsonify({'error': 'El folio no es válido. Ejemplos: RES-7 o APT-3.'}), 400

    correo = contacto.lower()
    digitos = re.sub(r'\D', '', contacto)
    # Evita que un texto cualquiera ("a", "1") coincida con teléfonos parciales.
    digitos = digitos if len(digitos) >= 7 else '__sin_telefono__'

    conn = None
    try:
        conn = get_db_connection(current_app.config)
        with conn.cursor() as cursor:
            reservas, apartados = [], []

            if folio is None or folio[0] == 'RES':
                sql_reservas = f"""
                    SELECT r.id, 'reserva' as tipo, r.nombre_visitante as nombre,
                           r.email_visitante as email, r.telefono_visitante as telefono,
                           r.estado, r.respuesta_artesano,
                           CONCAT(r.fecha_reserva, ' ', COALESCE(r.hora_reserva, '')) as fecha_visita,
                           r.numero_personas,
                           a.nombre_taller, a.telefono_whatsapp, a.google_maps_url
                    FROM reservas r
                    LEFT JOIN artesanias a ON r.taller_id = a.id
                    WHERE (LOWER(r.email_visitante) = %s
                           OR {_TEL_SQL.format(col='r.telefono_visitante')} = %s)
                """
                params = [correo, digitos]
                if folio:
                    sql_reservas += " AND r.id = %s"
                    params.append(folio[1])
                cursor.execute(sql_reservas, tuple(params))
                reservas = cursor.fetchall()

            if folio is None or folio[0] == 'APT':
                sql_apartados = f"""
                    SELECT ap.id, 'apartado' as tipo, ap.nombre_cliente as nombre,
                           ap.email_cliente as email, ap.telefono_cliente as telefono,
                           ap.estado, ap.respuesta_artesano, ap.fecha_creacion as fecha_apartado,
                           ap.cantidad,
                           COALESCE(p.nombre_pieza, 'Pieza Artesanal') AS nombre_producto,
                           COALESCE(p.precio, 0) AS precio_unitario,
                           (ap.cantidad * COALESCE(p.precio, 0)) AS precio_total,
                           a.nombre_taller, a.telefono_whatsapp, a.google_maps_url
                    FROM apartados ap
                    LEFT JOIN artesanias a ON ap.taller_id = a.id
                    LEFT JOIN productos p ON ap.producto_id = p.id
                    WHERE (LOWER(ap.email_cliente) = %s
                           OR {_TEL_SQL.format(col='ap.telefono_cliente')} = %s)
                """
                params = [correo, digitos]
                if folio:
                    sql_apartados += " AND ap.id = %s"
                    params.append(folio[1])
                cursor.execute(sql_apartados, tuple(params))
                apartados = cursor.fetchall()

        if not reservas and not apartados:
            return jsonify({'error': 'No se encontraron registros con ese correo o teléfono.'}), 404

        return jsonify({'reservas': reservas, 'apartados': apartados}), 200

    except Exception:
        current_app.logger.exception("Error en seguimiento")
        return jsonify({'error': 'Error interno del servidor'}), 500
    finally:
        if conn:
            conn.close()


# Estados en los que el visitante ya no puede cancelar.
_ESTADOS_FINALES = ('cancelada', 'cancelado', 'rechazada', 'rechazado', 'completada', 'completado')
_TABLAS = {
    'RES': ('reservas', 'email_visitante', 'telefono_visitante', 'nombre_visitante', 'reserva'),
    'APT': ('apartados', 'email_cliente', 'telefono_cliente', 'nombre_cliente', 'apartado'),
}


@seguimiento_bp.route('/seguimiento/cancelar', methods=['POST'])
def cancelar_solicitud():
    """
    El visitante cancela su reserva o apartado
    ---
    tags:
      - Seguimiento
    consumes:
      - application/json
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - folio
            - contacto
          properties:
            folio:
              type: string
              example: "RES-7"
            contacto:
              type: string
              description: Correo o teléfono con el que se hizo la solicitud
    responses:
      200:
        description: Solicitud cancelada (se avisa al artesano)
      400:
        description: Folio inválido o la solicitud ya no se puede cancelar
      404:
        description: No existe una solicitud con ese folio y contacto
    """
    data = request.get_json(silent=True) or {}
    folio = _interpretar_folio(data.get('folio'))
    contacto = (data.get('contacto') or '').strip()
    if not folio or not contacto:
        return jsonify({'error': 'Indica el folio y el correo o teléfono de la solicitud.'}), 400

    prefijo, solicitud_id = folio
    tabla, col_email, col_tel, col_nombre, tipo = _TABLAS[prefijo]
    correo = contacto.lower()
    digitos = re.sub(r'\D', '', contacto)
    digitos = digitos if len(digitos) >= 7 else '__sin_telefono__'

    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            cursor.execute(
                f"SELECT id, taller_id, estado, {col_nombre} AS nombre FROM {tabla} "
                f"WHERE id = %s AND (LOWER({col_email}) = %s OR {_TEL_SQL.format(col=col_tel)} = %s)",
                (solicitud_id, correo, digitos),
            )
            fila = cursor.fetchone()
            if not fila:
                return jsonify({'error': 'No encontramos esa solicitud con el contacto indicado.'}), 404
            if (fila.get('estado') or '').strip().lower() in _ESTADOS_FINALES:
                return jsonify({'error': f'Esta {tipo} ya está {fila["estado"].lower()} y no se puede cancelar.'}), 400

            nuevo = 'Cancelada' if prefijo == 'RES' else 'Cancelado'
            cursor.execute(
                f"UPDATE {tabla} SET estado = %s, respuesta_artesano = %s WHERE id = %s",
                (nuevo, 'Cancelada por el visitante.', solicitud_id),
            )
            conn.commit()
            codigo = generar_folio(prefijo, solicitud_id)
            avisar_artesano(
                cursor, fila['taller_id'],
                f"Se canceló la {tipo} {codigo}",
                f"El visitante canceló su {tipo}:",
                {'Folio': codigo, 'Visitante': fila.get('nombre')},
            )
        return jsonify({'message': f'Tu {tipo} fue cancelada. Avisamos al taller.', 'estado': nuevo}), 200
    except Exception:
        conn.rollback()
        current_app.logger.exception("Error al cancelar solicitud")
        return jsonify({'error': 'Error interno del servidor'}), 500
    finally:
        conn.close()
