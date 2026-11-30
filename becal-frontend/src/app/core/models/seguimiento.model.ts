// Respuesta de POST /api/seguimiento (features/seguimiento).

interface SolicitudSeguida {
  id: number;
  nombre: string;
  email: string | null;
  telefono: string | null;
  estado: string;
  respuesta_artesano: string | null;
  nombre_taller: string | null;
  telefono_whatsapp: string | null;
  google_maps_url: string | null;
}

export interface ReservaSeguida extends SolicitudSeguida {
  tipo: 'reserva';
  fecha_visita: string;          // "2026-12-05 10:00"
  numero_personas: number;
}

export interface ApartadoSeguido extends SolicitudSeguida {
  tipo: 'apartado';
  fecha_apartado: string;        // ISO: "2026-11-30T09:15:00"
  cantidad: number;
  nombre_producto: string;
  precio_unitario: number;
  precio_total: number;
}

export interface ResultadoSeguimiento {
  reservas: ReservaSeguida[];
  apartados: ApartadoSeguido[];
}
