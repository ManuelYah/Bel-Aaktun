import base64
import binascii
import os
import re
import uuid

from flask import current_app, request

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

# Firmas (magic bytes) para comprobar que el archivo realmente es una imagen.
_FIRMAS_IMAGEN = (b"\x89PNG\r\n\x1a\n", b"\xff\xd8\xff")


def email_valido(valor):
    return bool(valor) and len(valor) <= 150 and bool(_EMAIL_RE.match(valor))


def es_imagen_real(archivo):
    """Verifica la firma del archivo (PNG, JPEG o WEBP) y deja el cursor al inicio."""
    cabecera = archivo.stream.read(12)
    archivo.stream.seek(0)
    if any(cabecera.startswith(firma) for firma in _FIRMAS_IMAGEN):
        return True
    return cabecera[:4] == b"RIFF" and cabecera[8:12] == b"WEBP"


def url_publica(ruta):
    """Convierte la ruta guardada de una foto en una URL absoluta.

    Las filas antiguas guardan 'http://127.0.0.1:5000/...'; se respetan tal cual.
    """
    if not ruta:
        return ruta
    if ruta.startswith(("http://", "https://")):
        return ruta
    base = current_app.config.get("PUBLIC_BASE_URL") or request.host_url.rstrip("/")
    return base + (ruta if ruta.startswith("/") else "/" + ruta)


def carpeta_fotos():
    return os.path.join(current_app.root_path, "static", "uploads", "comentarios")


def borrar_archivos_de_fotos(rutas):
    """Elimina del disco las fotos indicadas (solo dentro de la carpeta de fotos)."""
    carpeta = os.path.realpath(carpeta_fotos())
    for ruta in rutas:
        nombre = os.path.basename((ruta or "").split("?")[0])
        if not nombre:
            continue
        destino = os.path.realpath(os.path.join(carpeta, nombre))
        if os.path.dirname(destino) == carpeta and os.path.isfile(destino):
            try:
                os.remove(destino)
            except OSError:
                current_app.logger.warning("No se pudo borrar la foto %s", destino)


def ip_de_la_peticion():
    return (request.remote_addr or "desconocida")[:45]


# ---------------------------------------------------------------- imágenes de productos
# Antes se guardaban en la base como base64 (la tabla productos pesaba más de 1 MB).
# Ahora se guardan como archivos y en la base solo queda la ruta.
CARPETA_PRODUCTOS_URL = "/static/uploads/productos/"
MAX_IMAGEN_PRODUCTO = 5 * 1024 * 1024  # 5 MB por imagen
MAX_IMAGENES_PRODUCTO = 3
_DATA_URL_RE = re.compile(r"^data:image/(png|jpe?g|webp);base64,(.+)$", re.IGNORECASE | re.DOTALL)
_EXTENSIONES = {"png": "png", "jpg": "jpg", "jpeg": "jpg", "webp": "webp"}


def carpeta_productos(root_path=None):
    return os.path.join(root_path or current_app.root_path, "static", "uploads", "productos")


def _firma_de_imagen_valida(datos):
    if any(datos.startswith(firma) for firma in _FIRMAS_IMAGEN):
        return True
    return datos[:4] == b"RIFF" and datos[8:12] == b"WEBP"


def guardar_imagen_base64(data_url, root_path=None):
    """Guarda una imagen 'data:image/...;base64,...' y devuelve su ruta pública.

    Lanza ValueError si no es una imagen válida o pesa demasiado.
    """
    coincidencia = _DATA_URL_RE.match((data_url or "").strip())
    if not coincidencia:
        raise ValueError("Formato de imagen no soportado (usa PNG, JPG o WEBP).")
    try:
        datos = base64.b64decode(coincidencia.group(2), validate=False)
    except (binascii.Error, ValueError):
        raise ValueError("La imagen está dañada.")
    if len(datos) > MAX_IMAGEN_PRODUCTO:
        raise ValueError("Cada imagen debe pesar máximo 5 MB.")
    if not _firma_de_imagen_valida(datos):
        raise ValueError("El archivo no es una imagen válida.")

    carpeta = carpeta_productos(root_path)
    os.makedirs(carpeta, exist_ok=True)
    nombre = f"{uuid.uuid4().hex}.{_EXTENSIONES[coincidencia.group(1).lower()]}"
    with open(os.path.join(carpeta, nombre), "wb") as archivo:
        archivo.write(datos)
    return CARPETA_PRODUCTOS_URL + nombre


def normalizar_imagenes_producto(imagenes, root_path=None):
    """Convierte la lista que manda el frontend en las rutas que se guardan.

    - data:image/...                     -> se guarda como archivo
    - URL de una imagen ya subida         -> se guarda solo su ruta relativa
    - URL externa http(s)                 -> se respeta
    """
    rutas = []
    for valor in (imagenes or [])[:MAX_IMAGENES_PRODUCTO]:
        if not isinstance(valor, str) or not valor.strip():
            continue
        valor = valor.strip()
        if valor.startswith("data:"):
            rutas.append(guardar_imagen_base64(valor, root_path))
        elif CARPETA_PRODUCTOS_URL in valor:
            rutas.append(valor[valor.index(CARPETA_PRODUCTOS_URL):].split("?")[0])
        elif valor.startswith(("http://", "https://")):
            rutas.append(valor)
    return rutas


def imagenes_publicas(imagenes):
    """Rutas guardadas -> URLs absolutas para el frontend."""
    return [url_publica(ruta) for ruta in (imagenes or []) if isinstance(ruta, str) and ruta]


def borrar_imagenes_producto(rutas, root_path=None):
    """Borra del disco las imágenes subidas que ya no se usan."""
    carpeta = os.path.realpath(carpeta_productos(root_path))
    for ruta in rutas or []:
        if not isinstance(ruta, str) or CARPETA_PRODUCTOS_URL not in ruta:
            continue
        destino = os.path.realpath(os.path.join(carpeta, os.path.basename(ruta.split("?")[0])))
        if os.path.dirname(destino) == carpeta and os.path.isfile(destino):
            try:
                os.remove(destino)
            except OSError:
                pass
