from flask import Blueprint, request, jsonify, current_app, g
from app.extensions import get_db_connection
from app.notificaciones import enviar_enlace_recuperacion
from app.security import (
    gastar_tiempo_de_verificacion,
    crear_token,
    crear_token_recuperacion,
    hash_password,
    huella_coincide,
    leer_token_recuperacion,
    limite_login,
    limite_recuperacion,
    login_required,
    usuario_publico,
    validar_password_nueva,
    verificar_password,
)
from app.utils import ip_de_la_peticion

auth_bp = Blueprint('auth_bp', __name__)


# ==========================================
# AUTH / LOGIN (ARTESANO Y ADMINISTRADOR)
# ==========================================
@auth_bp.route('/auth/login', methods=['POST', 'OPTIONS'])
@auth_bp.route('/login', methods=['POST', 'OPTIONS'])
def login():
    """
    Iniciar sesión (artesano o administrador)
    ---
    tags:
      - Autenticación
    consumes:
      - application/json
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - email
            - password
          properties:
            email:
              type: string
              example: "artesano@belaaktun.com"
            password:
              type: string
              example: "123456"
    responses:
      200:
        description: Inicio de sesión exitoso. Devuelve token, fecha de expiración y usuario (con su rol).
      400:
        description: Correo y contraseña requeridos
      401:
        description: Credenciales inválidas
      429:
        description: Demasiados intentos fallidos
      500:
        description: Error interno del servidor
    """
    if request.method == 'OPTIONS':
        return jsonify({'status': 'ok'}), 200

    data = request.get_json(silent=True) or {}
    email = (data.get('email') or '').strip().lower()
    password = data.get('password')

    if not email or not password or not isinstance(password, str):
        return jsonify({'error': 'Correo y contraseña requeridos'}), 400

    cfg = current_app.config
    clave_ip = request.remote_addr or 'desconocida'
    if limite_login.bloqueado(clave_ip, cfg['LOGIN_MAX_FALLOS'], cfg['LOGIN_VENTANA_SEGUNDOS']):
        return jsonify({'error': 'Demasiados intentos fallidos. Espera unos minutos e inténtalo de nuevo.'}), 429

    conn = None
    try:
        conn = get_db_connection(cfg)
        with conn.cursor() as cursor:
            cursor.execute(
                "SELECT id, nombre, email, taller_id, rol, password_hash "
                "FROM usuarios WHERE LOWER(email) = %s",
                (email,)
            )
            usuario = cursor.fetchone()

        if usuario and verificar_password(usuario['password_hash'], password):
            limite_login.reiniciar(clave_ip)
            token, expira = crear_token(usuario)
            return jsonify({
                'message': 'Inicio de sesión exitoso',
                'token': token,
                'expires_at': expira,
                'user': usuario_publico(usuario),
            }), 200

        if not usuario:
            gastar_tiempo_de_verificacion(password)
        limite_login.registrar(clave_ip)
        return jsonify({'error': 'Credenciales inválidas'}), 401
    except Exception:
        current_app.logger.exception("Error en login")
        return jsonify({'error': 'Error interno del servidor'}), 500
    finally:
        if conn:
            conn.close()


@auth_bp.route('/auth/me', methods=['GET'])
@login_required
def perfil():
    """
    Datos del usuario con sesión activa
    ---
    tags:
      - Autenticación
    security:
      - Bearer: []
    responses:
      200:
        description: Usuario autenticado
      401:
        description: Sesión no válida o expirada
    """
    return jsonify({'user': usuario_publico(g.usuario)}), 200


@auth_bp.route('/auth/password', methods=['POST'])
@login_required
def cambiar_password():
    """
    Cambiar la contraseña de la sesión actual
    ---
    tags:
      - Autenticación
    security:
      - Bearer: []
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - actual
            - nueva
          properties:
            actual:
              type: string
            nueva:
              type: string
    responses:
      200:
        description: Contraseña actualizada
      400:
        description: La contraseña actual no coincide o la nueva no es válida
    """
    data = request.get_json(silent=True) or {}
    actual, nueva = data.get('actual') or '', data.get('nueva') or ''
    error = validar_password_nueva(nueva)
    if error:
        return jsonify({'error': error}), 400
    if actual == nueva:
        return jsonify({'error': 'La contraseña nueva debe ser distinta a la actual.'}), 400

    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            cursor.execute("SELECT password_hash FROM usuarios WHERE id = %s", (g.usuario['id'],))
            fila = cursor.fetchone()
            if not fila or not verificar_password(fila['password_hash'], actual):
                return jsonify({'error': 'La contraseña actual no es correcta.'}), 400
            cursor.execute(
                "UPDATE usuarios SET password_hash = %s WHERE id = %s",
                (hash_password(nueva), g.usuario['id']),
            )
        conn.commit()
        return jsonify({'message': 'Contraseña actualizada.'}), 200
    except Exception:
        conn.rollback()
        current_app.logger.exception("Error al cambiar contraseña")
        return jsonify({'error': 'Error interno del servidor'}), 500
    finally:
        conn.close()


@auth_bp.route('/auth/recuperar', methods=['POST'])
def solicitar_recuperacion():
    """
    Enviar por correo un enlace para restablecer la contraseña
    ---
    tags:
      - Autenticación
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - email
          properties:
            email:
              type: string
    responses:
      200:
        description: Respuesta genérica (no revela si el correo existe)
      429:
        description: Demasiadas solicitudes
    """
    generico = {'message': 'Si el correo está registrado, te enviamos un enlace para crear una nueva contraseña.'}
    ip = ip_de_la_peticion()
    if limite_recuperacion.bloqueado(ip, 5, 3600):
        return jsonify({'error': 'Demasiadas solicitudes. Intenta de nuevo más tarde.'}), 429
    limite_recuperacion.registrar(ip)

    email = ((request.get_json(silent=True) or {}).get('email') or '').strip().lower()
    if not email:
        return jsonify({'error': 'Escribe tu correo.'}), 400

    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            cursor.execute(
                "SELECT id, nombre, email, password_hash FROM usuarios WHERE LOWER(email) = %s",
                (email,),
            )
            usuario = cursor.fetchone()
    except Exception:
        current_app.logger.exception("Error al buscar usuario para recuperación")
        return jsonify({'error': 'Error interno del servidor'}), 500
    finally:
        conn.close()

    if usuario:
        base = current_app.config.get('FRONTEND_URL') or request.host_url.rstrip('/')
        enlace = f"{base}/restablecer?token={crear_token_recuperacion(usuario)}"
        enviar_enlace_recuperacion(usuario['email'], usuario['nombre'], enlace)
    return jsonify(generico), 200


@auth_bp.route('/auth/restablecer', methods=['POST'])
def restablecer_password():
    """
    Crear una contraseña nueva con el enlace recibido por correo
    ---
    tags:
      - Autenticación
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - token
            - password
          properties:
            token:
              type: string
            password:
              type: string
    responses:
      200:
        description: Contraseña actualizada
      400:
        description: Enlace inválido, vencido o ya usado, o contraseña no válida
    """
    data = request.get_json(silent=True) or {}
    error = validar_password_nueva(data.get('password'))
    if error:
        return jsonify({'error': error}), 400
    datos = leer_token_recuperacion(data.get('token') or '')
    invalido = jsonify({'error': 'El enlace no es válido o ya venció. Solicita uno nuevo.'}), 400
    if not datos:
        return invalido
    uid, huella = datos

    conn = get_db_connection(current_app.config)
    try:
        with conn.cursor() as cursor:
            cursor.execute("SELECT password_hash FROM usuarios WHERE id = %s", (uid,))
            fila = cursor.fetchone()
            if not fila or not huella_coincide(fila['password_hash'], huella):
                return invalido
            cursor.execute(
                "UPDATE usuarios SET password_hash = %s WHERE id = %s",
                (hash_password(data['password']), uid),
            )
        conn.commit()
        return jsonify({'message': 'Listo, ya puedes iniciar sesión con tu nueva contraseña.'}), 200
    except Exception:
        conn.rollback()
        current_app.logger.exception("Error al restablecer contraseña")
        return jsonify({'error': 'Error interno del servidor'}), 500
    finally:
        conn.close()
