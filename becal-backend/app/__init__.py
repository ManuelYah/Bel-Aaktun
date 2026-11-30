import logging

from flask import Flask
from werkzeug.middleware.proxy_fix import ProxyFix

from app.config import Config
from app.extensions import mail, cors, swagger
from app.json_provider import ApiJSONProvider


SECRET_KEY_LARGO_MINIMO = 32
_AYUDA_SECRET_KEY = (
    "Defínela en becal-backend/.env, por ejemplo con:  "
    "python -c \"import secrets; print(secrets.token_hex(32))\""
)


def _validar_secret_key(app):
    """La SECRET_KEY firma los tokens de sesión.

    Sin una clave fija, cada arranque generaba una nueva: todas las sesiones se
    cerraban en cada reinicio o despliegue (y con varios procesos podían no
    coincidir). En producción el backend ahora se niega a arrancar sin una
    clave válida; solo en pruebas o con FLASK_DEBUG=1 se permite una temporal.
    """
    definida = app.config.get("SECRET_KEY_DEFINIDA")
    clave = app.config.get("SECRET_KEY") or ""
    permisivo = app.config.get("TESTING") or app.config.get("FLASK_DEBUG")

    if definida and len(clave) >= SECRET_KEY_LARGO_MINIMO:
        return
    problema = (
        "SECRET_KEY no está definida" if not definida
        else f"SECRET_KEY es demasiado corta ({len(clave)} caracteres; mínimo {SECRET_KEY_LARGO_MINIMO})"
    )
    if permisivo:
        app.logger.warning("%s: se usa una temporal (solo desarrollo). %s", problema, _AYUDA_SECRET_KEY)
        return
    raise RuntimeError(f"{problema}. {_AYUDA_SECRET_KEY}")


def create_app(config_overrides=None):
    app = Flask(__name__)
    app.json = ApiJSONProvider(app)
    app.config.from_object(Config)
    if config_overrides:
        app.config.update(config_overrides)

    logging.basicConfig(level=logging.INFO)
    _validar_secret_key(app)

    # Detrás de nginx/un balanceador, para leer la IP real del visitante.
    if app.config["TRUST_PROXY"]:
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

    # Inicializar extensiones
    mail.init_app(app)
    cors.init_app(app, resources=app.config["CORS_RESOURCES"])
    swagger.init_app(app)

    # Migraciones, hash de contraseñas y administrador inicial
    if app.config["RUN_BOOTSTRAP"]:
        from app import bootstrap
        bootstrap.ejecutar(app)

    # Registrar Blueprints
    from app.routes.auth_routes import auth_bp
    from app.routes.reserva_routes import reserva_bp
    from app.routes.producto_routes import producto_bp
    from app.routes.apartado_routes import apartado_bp
    from app.routes.seguimiento_routes import seguimiento_bp
    from app.routes.foro_routes import foro_bp
    from app.routes.contacto_routes import contacto_bp
    from app.routes.admin_routes import admin_bp
    from app.routes.taller_routes import taller_bp

    app.register_blueprint(auth_bp, url_prefix='/api')
    app.register_blueprint(reserva_bp, url_prefix='/api')
    app.register_blueprint(producto_bp, url_prefix='/api')
    app.register_blueprint(apartado_bp, url_prefix='/api')
    app.register_blueprint(seguimiento_bp, url_prefix='/api')
    app.register_blueprint(contacto_bp, url_prefix='/api')
    app.register_blueprint(taller_bp, url_prefix='/api')
    app.register_blueprint(admin_bp)
    app.register_blueprint(foro_bp)

    @app.after_request
    def cabeceras_de_seguridad(respuesta):
        # Evita que un archivo subido se interprete como otro tipo de contenido.
        respuesta.headers.setdefault("X-Content-Type-Options", "nosniff")
        return respuesta

    return app
