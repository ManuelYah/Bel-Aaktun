"""Talleres / cuevas: lista pública (mapa, foro, filtros) y edición.

Antes la lista del mapa (con coordenadas y horario) y la del foro estaban
escritas en el frontend; ahora salen de la tabla `artesanias`.
"""
from flask import Blueprint, current_app, g, jsonify, request

from app.extensions import get_db_connection
from app.security import ROL_ADMIN, login_required, puede_gestionar_taller, roles_required, sin_permiso_sobre_taller

taller_bp = Blueprint("taller_bp", __name__)

COLUMNAS = (
    "id, nombre_taller, artesano_encargado, calidad_partidas, precio_promedio, "
    "telefono_whatsapp, google_maps_url, imagen_url, horario, lat, lng"
)

# Campos que se pueden editar y su largo máximo (None = número).
CAMPOS_EDITABLES = {
    "nombre_taller": 255,
    "artesano_encargado": 255,
    "calidad_partidas": 100,
    "precio_promedio": None,
    "telefono_whatsapp": 20,
    "google_maps_url": 1000,
    "imagen_url": 1000,
    "horario": 80,
    "lat": None,
    "lng": None,
}


def _error_interno(mensaje_log):
    current_app.logger.exception(mensaje_log)
    return jsonify({"error": "Error interno del servidor"}), 500


def _a_numero(fila):
    for campo in ("precio_promedio", "lat", "lng"):
        if fila.get(campo) is not None:
            fila[campo] = float(fila[campo])
    return fila


def _validar(data, parcial):
    """Devuelve (valores, error). Con parcial=True solo valida los campos enviados."""
    valores = {}
    for campo, largo in CAMPOS_EDITABLES.items():
        if campo not in data:
            continue
        valor = data.get(campo)
        if largo is None:
            if valor in (None, ""):
                valores[campo] = None
                continue
            try:
                valor = float(valor)
            except (TypeError, ValueError):
                return None, f"El campo {campo} debe ser un número."
            if campo == "lat" and not -90 <= valor <= 90:
                return None, "La latitud no es válida."
            if campo == "lng" and not -180 <= valor <= 180:
                return None, "La longitud no es válida."
            if campo == "precio_promedio" and valor < 0:
                return None, "El precio no puede ser negativo."
        else:
            valor = (valor or "").strip() if isinstance(valor, str) else ("" if valor is None else str(valor))
            if len(valor) > largo:
                return None, f"El campo {campo} es demasiado largo."
            if campo == "telefono_whatsapp" and valor and sum(c.isdigit() for c in valor) < 10:
                return None, "El WhatsApp debe incluir lada (ej. 529961234567)."
        valores[campo] = valor

    if not parcial and not valores.get("nombre_taller"):
        return None, "El nombre del taller es obligatorio."
    if "nombre_taller" in valores and not valores["nombre_taller"]:
        return None, "El nombre del taller no puede quedar vacío."
    return valores, None


@taller_bp.route("/talleres", methods=["GET"])
def listar_talleres():
    """
    Lista de talleres / cuevas (público)
    ---
    tags:
      - Talleres
    responses:
      200:
        description: Talleres con ubicación, horario y contacto
    """
    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            cursor.execute(f"SELECT {COLUMNAS} FROM artesanias ORDER BY id")
            return jsonify([_a_numero(f) for f in cursor.fetchall()]), 200
    except Exception:
        return _error_interno("Error al listar talleres")
    finally:
        conn.close()


@taller_bp.route("/talleres/<int:taller_id>", methods=["GET"])
def obtener_taller(taller_id):
    """
    Datos de un taller (público)
    ---
    tags:
      - Talleres
    parameters:
      - name: taller_id
        in: path
        type: integer
        required: true
    responses:
      200:
        description: Datos del taller
      404:
        description: No existe
    """
    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            cursor.execute(f"SELECT {COLUMNAS} FROM artesanias WHERE id = %s", (taller_id,))
            fila = cursor.fetchone()
        if not fila:
            return jsonify({"error": "Taller no encontrado"}), 404
        return jsonify(_a_numero(fila)), 200
    except Exception:
        return _error_interno("Error al obtener taller")
    finally:
        conn.close()


@taller_bp.route("/talleres/<int:taller_id>", methods=["PUT"])
@login_required
def actualizar_taller(taller_id):
    """
    Editar un taller (su artesano o un administrador)
    ---
    tags:
      - Talleres
    security:
      - Bearer: []
    parameters:
      - name: taller_id
        in: path
        type: integer
        required: true
      - in: body
        name: body
        schema:
          type: object
          properties:
            nombre_taller:
              type: string
            horario:
              type: string
              example: "9:00 AM - 7:00 PM"
            telefono_whatsapp:
              type: string
            lat:
              type: number
            lng:
              type: number
    responses:
      200:
        description: Taller actualizado
      400:
        description: Datos inválidos
      403:
        description: No es su taller
      404:
        description: No existe
    """
    if not puede_gestionar_taller(g.usuario, taller_id):
        return sin_permiso_sobre_taller()
    valores, error = _validar(request.get_json(silent=True) or {}, parcial=True)
    if error:
        return jsonify({"error": error}), 400
    if not valores:
        return jsonify({"error": "No hay cambios que guardar."}), 400

    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            cursor.execute("SELECT id FROM artesanias WHERE id = %s", (taller_id,))
            if not cursor.fetchone():
                return jsonify({"error": "Taller no encontrado"}), 404
            asignaciones = ", ".join(f"{campo} = %s" for campo in valores)
            cursor.execute(
                f"UPDATE artesanias SET {asignaciones} WHERE id = %s",
                (*valores.values(), taller_id),
            )
            cursor.execute(f"SELECT {COLUMNAS} FROM artesanias WHERE id = %s", (taller_id,))
            fila = cursor.fetchone()
        conn.commit()
        return jsonify(_a_numero(fila)), 200
    except Exception:
        conn.rollback()
        return _error_interno("Error al actualizar taller")
    finally:
        conn.close()


@taller_bp.route("/talleres", methods=["POST"])
@roles_required(ROL_ADMIN)
def crear_taller():
    """
    Registrar un taller nuevo (solo administrador)
    ---
    tags:
      - Talleres
    security:
      - Bearer: []
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - nombre_taller
          properties:
            nombre_taller:
              type: string
    responses:
      201:
        description: Taller creado
      400:
        description: Datos inválidos
    """
    valores, error = _validar(request.get_json(silent=True) or {}, parcial=False)
    if error:
        return jsonify({"error": error}), 400

    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            columnas = ", ".join(valores)
            marcas = ", ".join(["%s"] * len(valores))
            cursor.execute(f"INSERT INTO artesanias ({columnas}) VALUES ({marcas})", tuple(valores.values()))
            nuevo_id = cursor.lastrowid
            cursor.execute(f"SELECT {COLUMNAS} FROM artesanias WHERE id = %s", (nuevo_id,))
            fila = cursor.fetchone()
        conn.commit()
        return jsonify(_a_numero(fila)), 201
    except Exception:
        conn.rollback()
        return _error_interno("Error al crear taller")
    finally:
        conn.close()
