export type EstadoResena = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';
export type FiltroResena = EstadoResena | 'TODOS';
export type EstadoMensaje = 'NUEVO' | 'LEIDO' | 'ARCHIVADO';
export type FiltroMensaje = EstadoMensaje | 'TODOS';

export interface ResumenAdmin {
  comentarios_pendientes: number;
  mensajes_nuevos: number;
}

export interface ResenaAdmin {
  id: number;
  folio: string;
  tipo_solicitud: 'RESERVA' | 'APARTADO';
  taller_id: number;
  nombre_taller: string | null;
  autor_nombre: string;
  contacto: string;
  calificacion: number;
  titulo: string;
  descripcion: string;
  estado: EstadoResena;
  motivo_rechazo: string | null;
  created_at: string;
  fotos: string[];
}

export interface MensajeContacto {
  id: number;
  nombre: string;
  email: string | null;
  telefono: string | null;
  mensaje: string;
  estado: EstadoMensaje;
  created_at: string;
}
