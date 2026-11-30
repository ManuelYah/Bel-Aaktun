"""Correos automáticos para artesanos y visitantes.

Ningún error de correo interrumpe la petición: se registra y se sigue.
Si MAIL_USERNAME está vacío, Flask-Mail no envía nada (MAIL_SUPPRESS_SEND).
"""
from html import escape

from flask import current_app
from flask_mail import Message

from app.extensions import mail

_PLANTILLA = """
<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;
            border: 1px solid #e0e0e0; border-radius: 12px;">
  <h2 style="color: #c45b35; text-align: center; margin-top: 0;">Bel-Aaktun: Ruta de las Cuevas</h2>
  <hr style="border: 0; border-top: 1px solid #eee;">
  {cuerpo}
  <hr style="border: 0; border-top: 1px solid #eee;">
  <p style="color: #888; font-size: 12px; text-align: center;">
    Bécal, Calkiní, Campeche · Mensaje automático, no respondas a este correo.
  </p>
</div>
"""

_ESTADOS_LEGIBLES = {
    "confirmada": "Confirmada", "confirmado": "Confirmado",
    "cancelada": "Cancelada", "cancelado": "Cancelado",
    "rechazada": "Rechazada", "rechazado": "Rechazado",
    "pendiente": "Pendiente", "revisado": "Revisado",
}


def _fila(etiqueta, valor):
    return f'<p style="margin: 5px 0;"><strong>{escape(etiqueta)}:</strong> {escape(str(valor))}</p>'


def enviar_correo(asunto, destinatarios, cuerpo_html):
    destinatarios = [d for d in (destinatarios or []) if d]
    if not destinatarios:
        return False
    try:
        msg = Message(subject=asunto, recipients=destinatarios)
        msg.html = _PLANTILLA.format(cuerpo=cuerpo_html)
        mail.send(msg)
        return True
    except Exception as error:  # noqa: BLE001 - un correo nunca debe tumbar la petición
        current_app.logger.error("No se pudo enviar el correo '%s': %s", asunto, error)
        return False


def correos_del_taller(cursor, taller_id):
    cursor.execute(
        "SELECT email FROM usuarios WHERE taller_id = %s AND rol = 'ARTESANO'",
        (taller_id,),
    )
    return [fila["email"] for fila in cursor.fetchall() if fila.get("email")]


def avisar_artesano(cursor, taller_id, asunto, titulo, datos):
    """Aviso al artesano: nueva reserva, nuevo apartado o una cancelación."""
    filas = "".join(_fila(k, v) for k, v in datos.items() if v not in (None, ""))
    cuerpo = (
        f"<p>{escape(titulo)}</p>"
        f'<div style="background-color: #f9f8f5; padding: 15px; border-radius: 8px;">{filas}</div>'
        "<p>Entra a tu panel de artesano en Bel-Aaktun para responder.</p>"
    )
    return enviar_correo(asunto, correos_del_taller(cursor, taller_id), cuerpo)


def estado_legible(estado):
    return _ESTADOS_LEGIBLES.get((estado or "").strip().lower(), estado or "Actualizado")


def avisar_respuesta_al_visitante(email, nombre, tipo, folio, estado, respuesta, nombre_taller):
    """Aviso al visitante cuando el artesano confirma o rechaza su solicitud."""
    estado_texto = estado_legible(estado)
    mensaje = (
        f"<p style='margin: 10px 0 0;'><strong>Mensaje del artesano:</strong><br>{escape(respuesta)}</p>"
        if respuesta else ""
    )
    cuerpo = (
        f"<p>Hola <strong>{escape(nombre or 'visitante')}</strong>,</p>"
        f"<p>El taller <strong>{escape(nombre_taller or 'artesanal')}</strong> respondió a tu {escape(tipo)}.</p>"
        '<div style="background-color: #f9f8f5; padding: 15px; border-radius: 8px;">'
        f"{_fila('Folio', folio)}{_fila('Estado', estado_texto)}{mensaje}"
        "</div>"
        "<p>Puedes consultarla cuando quieras en «Consultar mi estatus» del sitio.</p>"
    )
    return enviar_correo(f"Tu {tipo} {folio}: {estado_texto}", [email], cuerpo)


def enviar_enlace_recuperacion(email, nombre, enlace):
    cuerpo = (
        f"<p>Hola <strong>{escape(nombre or '')}</strong>,</p>"
        "<p>Recibimos una solicitud para restablecer la contraseña de tu cuenta en Bel-Aaktun.</p>"
        f'<p style="text-align: center; margin: 24px 0;">'
        f'<a href="{escape(enlace)}" style="background: #c45b35; color: #fff; padding: 12px 22px; '
        f'border-radius: 999px; text-decoration: none; font-weight: bold;">Crear nueva contraseña</a></p>'
        "<p>El enlace vale por 1 hora y solo se puede usar una vez. "
        "Si no fuiste tú, ignora este correo: tu contraseña no cambia.</p>"
    )
    return enviar_correo("Restablece tu contraseña de Bel-Aaktun", [email], cuerpo)
