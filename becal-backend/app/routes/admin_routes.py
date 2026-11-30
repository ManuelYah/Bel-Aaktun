"""Panel de administración: moderación de reseñas y bandeja de mensajes."""
from datetime import datetime

from flask import Blueprint, current_app, g, jsonify, request

from app.extensions import get_db_connection
from app.security import ROL_ADMIN, ROL_ARTESANO, hash_password, roles_required, validar_password_nueva
from app.utils import borrar_archivos_de_fotos, email_valido, url_publica

admin_bp = Blueprint("admin_bp", __name__, url_prefix="/api/admin")

ESTADOS_COMENTARIO = ("PENDIENTE", "APROBADO", "RECHAZADO")
ESTADOS_MENSAJE = ("NUEVO", "LEIDO", "ARCHIVADO")
LIMITE_MAXIMO = 200


def _limite():
    valor = request.args.get("limit", default=100, type=int)
    return max(1, min(valor or 100, LIMITE_MAXIMO))


def _error_interno(mensaje_log):
    current_app.logger.exception(mensaje_log)
    return jsonify({"error": "Error interno del servidor"}), 500


# ---------------------------------------------------------------- resumen
@admin_bp.route("/resumen", methods=["GET"])
@roles_required(ROL_ADMIN)
def resumen_admin():
    """
    Contadores para las insignias del panel
    ---
    tags:
      - Administración
    security:
      - Bearer: []
    responses:
      200:
        description: Reseñas pendientes y mensajes nuevos
      401:
        description: Sesión no válida
      403:
        description: Solo administradores
    """
    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            cursor.execute("SELECT COUNT(*) AS n FROM comentarios_taller WHERE estado = 'PENDIENTE'")
            pendientes = cursor.fetchone()["n"]
            cursor.execute("SELECT COUNT(*) AS n FROM mensajes_contacto WHERE estado = 'NUEVO'")
            nuevos = cursor.fetchone()["n"]
        return jsonify({
            "comentarios_pendientes": int(pendientes),
            "mensajes_nuevos": int(nuevos),
        }), 200
    except Exception:
        return _error_interno("Error en resumen de administración")
    finally:
        conn.close()


# ---------------------------------------------------------------- reseñas
@admin_bp.route("/comentarios", methods=["GET"])
@roles_required(ROL_ADMIN)
def listar_comentarios_admin():
    """
    Listar reseñas del foro por estado
    ---
    tags:
      - Administración
    security:
      - Bearer: []
    parameters:
      - in: query
        name: estado
        type: string
        enum: [PENDIENTE, APROBADO, RECHAZADO, TODOS]
        default: PENDIENTE
      - in: query
        name: limit
        type: integer
        default: 100
    responses:
      200:
        description: Lista de reseñas con fotos y datos de contacto
      400:
        description: Estado no válido
      401:
        description: Sesión no válida
      403:
        description: Solo administradores
    """
    estado = (request.args.get("estado") or "PENDIENTE").strip().upper()
    if estado != "TODOS" and estado not in ESTADOS_COMENTARIO:
        return jsonify({"error": "Estado no válido."}), 400

    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            sql = """
                SELECT c.id, c.folio, c.tipo_solicitud, c.taller_id, a.nombre_taller,
                       c.autor_nombre, c.contacto_verificado AS contacto,
                       c.calificacion, c.titulo, c.descripcion, c.estado,
                       c.motivo_rechazo, c.created_at, c.updated_at, c.moderado_en
                FROM comentarios_taller c
                LEFT JOIN artesanias a ON c.taller_id = a.id
            """
            params = []
            if estado != "TODOS":
                sql += " WHERE c.estado = %s"
                params.append(estado)
            sql += " ORDER BY c.created_at DESC, c.id DESC LIMIT %s"
            params.append(_limite())
            cursor.execute(sql, tuple(params))
            comentarios = cursor.fetchall()

            for item in comentarios:
                cursor.execute(
                    "SELECT foto_url FROM comentario_fotos "
                    "WHERE comentario_id = %s ORDER BY orden ASC, id ASC LIMIT 3",
                    (item["id"],),
                )
                item["fotos"] = [url_publica(f["foto_url"]) for f in cursor.fetchall()]
        return jsonify(comentarios), 200
    except Exception:
        return _error_interno("Error al listar reseñas para el administrador")
    finally:
        conn.close()


@admin_bp.route("/comentarios/<int:comentario_id>", methods=["PATCH"])
@roles_required(ROL_ADMIN)
def moderar_comentario(comentario_id):
    """
    Aprobar, rechazar o regresar a pendiente una reseña
    ---
    tags:
      - Administración
    security:
      - Bearer: []
    consumes:
      - application/json
    parameters:
      - in: path
        name: comentario_id
        type: integer
        required: true
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - estado
          properties:
            estado:
              type: string
              enum: [APROBADO, RECHAZADO, PENDIENTE]
            motivo:
              type: string
              description: Motivo del rechazo (opcional, máximo 255 caracteres)
    responses:
      200:
        description: Reseña actualizada. Solo las APROBADO aparecen en el foro
      400:
        description: Estado no válido
      404:
        description: Reseña no encontrada
    """
    data = request.get_json(silent=True) or {}
    estado = (data.get("estado") or "").strip().upper()
    if estado not in ESTADOS_COMENTARIO:
        return jsonify({"error": "Estado no válido."}), 400

    motivo = (data.get("motivo") or "").strip()[:255] if estado == "RECHAZADO" else ""

    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            cursor.execute("SELECT id FROM comentarios_taller WHERE id = %s", (comentario_id,))
            if not cursor.fetchone():
                return jsonify({"error": "Reseña no encontrada."}), 404

            moderado_por = None if estado == "PENDIENTE" else g.usuario["id"]
            moderado_en = None if estado == "PENDIENTE" else datetime.now()
            cursor.execute(
                """
                UPDATE comentarios_taller
                SET estado = %s, motivo_rechazo = %s, moderado_por = %s, moderado_en = %s
                WHERE id = %s
                """,
                (estado, motivo or None, moderado_por, moderado_en, comentario_id),
            )
        conn.commit()
        return jsonify({"message": "Reseña actualizada.", "id": comentario_id, "estado": estado}), 200
    except Exception:
        conn.rollback()
        return _error_interno("Error al moderar reseña")
    finally:
        conn.close()


@admin_bp.route("/comentarios/<int:comentario_id>", methods=["DELETE"])
@roles_required(ROL_ADMIN)
def eliminar_comentario(comentario_id):
    """
    Eliminar una reseña y sus fotos
    ---
    tags:
      - Administración
    security:
      - Bearer: []
    parameters:
      - in: path
        name: comentario_id
        type: integer
        required: true
    responses:
      200:
        description: Reseña eliminada
      404:
        description: Reseña no encontrada
    """
    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            cursor.execute("SELECT id FROM comentarios_taller WHERE id = %s", (comentario_id,))
            if not cursor.fetchone():
                return jsonify({"error": "Reseña no encontrada."}), 404

            cursor.execute("SELECT foto_url FROM comentario_fotos WHERE comentario_id = %s", (comentario_id,))
            rutas = [fila["foto_url"] for fila in cursor.fetchall()]
            cursor.execute("DELETE FROM comentario_fotos WHERE comentario_id = %s", (comentario_id,))
            cursor.execute("DELETE FROM comentarios_taller WHERE id = %s", (comentario_id,))
        conn.commit()
        borrar_archivos_de_fotos(rutas)
        return jsonify({"message": "Reseña eliminada."}), 200
    except Exception:
        conn.rollback()
        return _error_interno("Error al eliminar reseña")
    finally:
        conn.close()


# ---------------------------------------------------------------- mensajes de contacto
@admin_bp.route("/mensajes", methods=["GET"])
@roles_required(ROL_ADMIN)
def listar_mensajes():
    """
    Listar mensajes enviados desde el formulario de contacto
    ---
    tags:
      - Administración
    security:
      - Bearer: []
    parameters:
      - in: query
        name: estado
        type: string
        enum: [NUEVO, LEIDO, ARCHIVADO, TODOS]
        default: NUEVO
      - in: query
        name: limit
        type: integer
        default: 100
    responses:
      200:
        description: Lista de mensajes
      400:
        description: Estado no válido
    """
    estado = (request.args.get("estado") or "NUEVO").strip().upper()
    if estado != "TODOS" and estado not in ESTADOS_MENSAJE:
        return jsonify({"error": "Estado no válido."}), 400

    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            sql = (
                "SELECT id, nombre, email, telefono, mensaje, estado, created_at, leido_en "
                "FROM mensajes_contacto"
            )
            params = []
            if estado != "TODOS":
                sql += " WHERE estado = %s"
                params.append(estado)
            sql += " ORDER BY created_at DESC, id DESC LIMIT %s"
            params.append(_limite())
            cursor.execute(sql, tuple(params))
            return jsonify(cursor.fetchall()), 200
    except Exception:
        return _error_interno("Error al listar mensajes de contacto")
    finally:
        conn.close()


@admin_bp.route("/mensajes/<int:mensaje_id>", methods=["PATCH"])
@roles_required(ROL_ADMIN)
def actualizar_mensaje(mensaje_id):
    """
    Marcar un mensaje como nuevo, leído o archivado
    ---
    tags:
      - Administración
    security:
      - Bearer: []
    consumes:
      - application/json
    parameters:
      - in: path
        name: mensaje_id
        type: integer
        required: true
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - estado
          properties:
            estado:
              type: string
              enum: [NUEVO, LEIDO, ARCHIVADO]
    responses:
      200:
        description: Mensaje actualizado
      400:
        description: Estado no válido
      404:
        description: Mensaje no encontrado
    """
    data = request.get_json(silent=True) or {}
    estado = (data.get("estado") or "").strip().upper()
    if estado not in ESTADOS_MENSAJE:
        return jsonify({"error": "Estado no válido."}), 400

    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            cursor.execute("SELECT id FROM mensajes_contacto WHERE id = %s", (mensaje_id,))
            if not cursor.fetchone():
                return jsonify({"error": "Mensaje no encontrado."}), 404
            leido_en = None if estado == "NUEVO" else datetime.now()
            cursor.execute(
                "UPDATE mensajes_contacto SET estado = %s, leido_en = %s WHERE id = %s",
                (estado, leido_en, mensaje_id),
            )
        conn.commit()
        return jsonify({"message": "Mensaje actualizado.", "id": mensaje_id, "estado": estado}), 200
    except Exception:
        conn.rollback()
        return _error_interno("Error al actualizar mensaje")
    finally:
        conn.close()


@admin_bp.route("/mensajes/<int:mensaje_id>", methods=["DELETE"])
@roles_required(ROL_ADMIN)
def eliminar_mensaje(mensaje_id):
    """
    Eliminar un mensaje de contacto
    ---
    tags:
      - Administración
    security:
      - Bearer: []
    parameters:
      - in: path
        name: mensaje_id
        type: integer
        required: true
    responses:
      200:
        description: Mensaje eliminado
      404:
        description: Mensaje no encontrado
    """
    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            cursor.execute("SELECT id FROM mensajes_contacto WHERE id = %s", (mensaje_id,))
            if not cursor.fetchone():
                return jsonify({"error": "Mensaje no encontrado."}), 404
            cursor.execute("DELETE FROM mensajes_contacto WHERE id = %s", (mensaje_id,))
        conn.commit()
        return jsonify({"message": "Mensaje eliminado."}), 200
    except Exception:
        conn.rollback()
        return _error_interno("Error al eliminar mensaje")
    finally:
        conn.close()


# ---------------------------------------------------------------- artesanos
@admin_bp.route("/artesanos", methods=["GET"])
@roles_required(ROL_ADMIN)
def listar_artesanos():
    """
    Cuentas de artesanos
    ---
    tags:
      - Administración
    security:
      - Bearer: []
    responses:
      200:
        description: Artesanos con el nombre de su taller
    """
    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            cursor.execute(
                "SELECT u.id, u.nombre, u.email, u.taller_id, a.nombre_taller "
                "FROM usuarios u LEFT JOIN artesanias a ON a.id = u.taller_id "
                "WHERE u.rol = %s ORDER BY u.nombre",
                (ROL_ARTESANO,),
            )
            return jsonify(cursor.fetchall()), 200
    except Exception:
        return _error_interno("Error al listar artesanos")
    finally:
        conn.close()


@admin_bp.route("/artesanos", methods=["POST"])
@roles_required(ROL_ADMIN)
def crear_artesano():
    """
    Crear la cuenta de un artesano
    ---
    tags:
      - Administración
    security:
      - Bearer: []
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - nombre
            - email
            - password
            - taller_id
          properties:
            nombre:
              type: string
            email:
              type: string
            password:
              type: string
            taller_id:
              type: integer
    responses:
      201:
        description: Cuenta creada
      400:
        description: Datos inválidos
      409:
        description: El correo ya está registrado
    """
    data = request.get_json(silent=True) or {}
    nombre = (data.get("nombre") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    if not 2 <= len(nombre) <= 100:
        return jsonify({"error": "Escribe el nombre del artesano."}), 400
    if not email_valido(email):
        return jsonify({"error": "El correo no es válido."}), 400
    error = validar_password_nueva(password)
    if error:
        return jsonify({"error": error}), 400
    try:
        taller_id = int(data.get("taller_id"))
    except (TypeError, ValueError):
        return jsonify({"error": "Selecciona el taller del artesano."}), 400

    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            cursor.execute("SELECT id FROM artesanias WHERE id = %s", (taller_id,))
            if not cursor.fetchone():
                return jsonify({"error": "El taller no existe."}), 400
            cursor.execute("SELECT id FROM usuarios WHERE LOWER(email) = %s", (email,))
            if cursor.fetchone():
                return jsonify({"error": "Ese correo ya tiene una cuenta."}), 409
            cursor.execute(
                "INSERT INTO usuarios (nombre, email, password_hash, taller_id, rol) VALUES (%s, %s, %s, %s, %s)",
                (nombre, email, hash_password(password), taller_id, ROL_ARTESANO),
            )
            nuevo_id = cursor.lastrowid
        conn.commit()
        return jsonify({"id": nuevo_id, "nombre": nombre, "email": email, "taller_id": taller_id}), 201
    except Exception:
        conn.rollback()
        return _error_interno("Error al crear artesano")
    finally:
        conn.close()


@admin_bp.route("/artesanos/<int:usuario_id>/password", methods=["POST"])
@roles_required(ROL_ADMIN)
def restablecer_password_artesano(usuario_id):
    """
    Asignar una contraseña nueva a un artesano
    ---
    tags:
      - Administración
    security:
      - Bearer: []
    parameters:
      - name: usuario_id
        in: path
        type: integer
        required: true
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - password
          properties:
            password:
              type: string
    responses:
      200:
        description: Contraseña actualizada
      400:
        description: Contraseña no válida
      404:
        description: El artesano no existe
    """
    password = (request.get_json(silent=True) or {}).get("password") or ""
    error = validar_password_nueva(password)
    if error:
        return jsonify({"error": error}), 400
    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            cursor.execute("SELECT id FROM usuarios WHERE id = %s AND rol = %s", (usuario_id, ROL_ARTESANO))
            if not cursor.fetchone():
                return jsonify({"error": "Artesano no encontrado."}), 404
            cursor.execute(
                "UPDATE usuarios SET password_hash = %s WHERE id = %s",
                (hash_password(password), usuario_id),
            )
        conn.commit()
        return jsonify({"message": "Contraseña actualizada."}), 200
    except Exception:
        conn.rollback()
        return _error_interno("Error al restablecer contraseña de artesano")
    finally:
        conn.close()


# ---------------------------------------------------------------- todas las solicitudes
@admin_bp.route("/solicitudes", methods=["GET"])
@roles_required(ROL_ADMIN)
def listar_solicitudes():
    """
    Reservas y apartados de todos los talleres
    ---
    tags:
      - Administración
    security:
      - Bearer: []
    parameters:
      - name: tipo
        in: query
        type: string
        enum: [reservas, apartados]
      - name: taller_id
        in: query
        type: integer
      - name: limit
        in: query
        type: integer
    responses:
      200:
        description: Lista ordenada de la más reciente a la más antigua
    """
    tipo = (request.args.get("tipo") or "reservas").strip().lower()
    taller_id = request.args.get("taller_id", type=int)
    if tipo == "apartados":
        sql = (
            "SELECT ap.id, ap.taller_id, a.nombre_taller, ap.nombre_cliente AS nombre, ap.email_cliente AS email, "
            "ap.telefono_cliente AS telefono, ap.estado, ap.fecha_creacion, ap.cantidad, p.nombre_pieza "
            "FROM apartados ap LEFT JOIN artesanias a ON a.id = ap.taller_id "
            "LEFT JOIN productos p ON p.id = ap.producto_id"
        )
        alias = "ap"
    else:
        sql = (
            "SELECT r.id, r.taller_id, a.nombre_taller, r.nombre_visitante AS nombre, r.email_visitante AS email, "
            "r.telefono_visitante AS telefono, r.estado, r.fecha_creacion, r.fecha_reserva, r.hora_reserva, "
            "r.numero_personas FROM reservas r LEFT JOIN artesanias a ON a.id = r.taller_id"
        )
        alias = "r"
    params = []
    if taller_id:
        sql += f" WHERE {alias}.taller_id = %s"
        params.append(taller_id)
    sql += f" ORDER BY {alias}.id DESC LIMIT %s"
    params.append(_limite())

    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            cursor.execute(sql, tuple(params))
            return jsonify(cursor.fetchall()), 200
    except Exception:
        return _error_interno("Error al listar solicitudes")
    finally:
        conn.close()


# ---------------------------------------------------------------- estadísticas
def _por_estado(cursor, tabla):
    """Cuenta por estado unificando femenino/masculino (confirmada/confirmado)."""
    cursor.execute(
        f"SELECT LOWER(COALESCE(estado, 'pendiente')) AS estado, COUNT(*) AS n FROM {tabla} "
        "GROUP BY LOWER(COALESCE(estado, 'pendiente'))"
    )
    equivalencias = {
        "confirmado": "confirmada", "cancelado": "cancelada", "rechazado": "rechazada",
        "completado": "completada", "": "pendiente",
    }
    conteo = {}
    for fila in cursor.fetchall():
        clave = equivalencias.get(fila["estado"], fila["estado"])
        conteo[clave] = conteo.get(clave, 0) + int(fila["n"])
    return {"total": sum(conteo.values()), "por_estado": conteo}


@admin_bp.route("/estadisticas", methods=["GET"])
@roles_required(ROL_ADMIN)
def estadisticas():
    """
    Números generales del sitio
    ---
    tags:
      - Administración
    security:
      - Bearer: []
    responses:
      200:
        description: Conteos por estado y totales
    """
    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            reservas = _por_estado(cursor, "reservas")
            apartados = _por_estado(cursor, "apartados")
            cursor.execute(
                "SELECT COALESCE(SUM(numero_personas), 0) AS n FROM reservas "
                "WHERE LOWER(COALESCE(estado, '')) IN ('confirmada', 'confirmado')"
            )
            visitantes = int(cursor.fetchone()["n"] or 0)
            cursor.execute("SELECT COUNT(*) AS n FROM productos")
            productos = int(cursor.fetchone()["n"])
            cursor.execute("SELECT COUNT(*) AS n FROM artesanias")
            talleres = int(cursor.fetchone()["n"])
            cursor.execute(
                "SELECT COUNT(*) AS n, AVG(calificacion) AS promedio FROM comentarios_taller WHERE estado = 'APROBADO'"
            )
            resenas = cursor.fetchone()
            cursor.execute(
                "SELECT a.id, a.nombre_taller, COUNT(r.id) AS reservas FROM artesanias a "
                "LEFT JOIN reservas r ON r.taller_id = a.id GROUP BY a.id, a.nombre_taller "
                "ORDER BY COUNT(r.id) DESC, a.id LIMIT 5"
            )
            top = cursor.fetchall()
        return jsonify({
            "reservas": reservas,
            "apartados": apartados,
            "visitantes_confirmados": visitantes,
            "productos": productos,
            "talleres": talleres,
            "resenas_aprobadas": int(resenas["n"] or 0),
            "calificacion_promedio": round(float(resenas["promedio"] or 0), 1),
            "talleres_mas_reservados": [
                {"id": f["id"], "nombre_taller": f["nombre_taller"], "reservas": int(f["reservas"])} for f in top
            ],
        }), 200
    except Exception:
        return _error_interno("Error en estadísticas")
    finally:
        conn.close()
