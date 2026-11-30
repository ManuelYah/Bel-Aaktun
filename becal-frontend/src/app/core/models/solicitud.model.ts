// Respuesta del artesano a una reserva o a un apartado (features/dashboard).
export interface CambioEstadoSolicitud {
  estado: string;
  respuesta_artesano: string;
}

// Respuesta del backend al registrar una reserva o un apartado.
export interface RespuestaSolicitud {
  folio: string;
  message?: string;
}
