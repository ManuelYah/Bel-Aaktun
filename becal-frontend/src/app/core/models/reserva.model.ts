// Reserva de visita a un taller.
// Se usa al crear la reserva (features/reserva) y al gestionarla desde el panel del artesano (features/dashboard).
export interface Reserva {
  id?: number;                 // Lo asigna el backend al crear la reserva
  taller_id: number;
  nombre_visitante: string;
  email_visitante: string;
  telefono_visitante: string;
  numero_personas: number;
  fecha_reserva: string;
  hora_reserva: string;
  estado?: string;             // 'pendiente' | 'Confirmada' | 'Cancelada'
  respuesta_artesano?: string;
}

export interface SesionArtesano {
  id: number;
  nombre: string;
  email: string;
  taller_id: number;
  nombre_taller: string;
  token?: string;
}
