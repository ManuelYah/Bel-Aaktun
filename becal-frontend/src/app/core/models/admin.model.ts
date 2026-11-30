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

// Cuenta de artesano (pestaña Artesanos).
export interface ArtesanoAdmin {
  id: number;
  nombre: string;
  email: string;
  taller_id: number | null;
  nombre_taller: string | null;
}

export interface NuevoArtesano {
  nombre: string;
  email: string;
  password: string;
  taller_id: number;
}

export type TipoSolicitud = 'reservas' | 'apartados';

// Reserva o apartado de cualquier taller (pestaña Solicitudes).
export interface SolicitudAdmin {
  id: number;
  taller_id: number;
  nombre_taller: string | null;
  nombre: string;
  email: string | null;
  telefono: string | null;
  estado: string | null;
  fecha_creacion: string | null;
  // Solo reservas
  fecha_reserva?: string;
  hora_reserva?: string;
  numero_personas?: number;
  // Solo apartados
  cantidad?: number;
  nombre_pieza?: string | null;
}

export interface ConteoPorEstado {
  total: number;
  por_estado: Record<string, number>;
}

export interface EstadisticasAdmin {
  reservas: ConteoPorEstado;
  apartados: ConteoPorEstado;
  visitantes_confirmados: number;
  productos: number;
  talleres: number;
  resenas_aprobadas: number;
  calificacion_promedio: number;
  talleres_mas_reservados: { id: number; nombre_taller: string; reservas: number }[];
}
