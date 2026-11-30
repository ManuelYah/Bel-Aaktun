// Mensaje que envía un visitante desde el formulario de contacto (features/contacto).
// El mensaje ya guardado, tal como lo ve el admin, es MensajeContacto (admin.model.ts).
export interface NuevoMensajeContacto {
  nombre: string;
  email: string;
  telefono: string;
  mensaje: string;
  /** Campo trampa anti-bots. */
  website: string;
}

export interface RespuestaContacto {
  message: string;
}
