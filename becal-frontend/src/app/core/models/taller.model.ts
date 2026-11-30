// Taller / cueva tal como lo devuelve GET /api/talleres (mapa, foro, panel).
export interface Taller {
  id: number;
  nombre_taller: string;
  artesano_encargado: string | null;
  calidad_partidas: string | null;
  precio_promedio: number | null;
  telefono_whatsapp: string | null;
  google_maps_url: string | null;
  imagen_url: string | null;
  horario: string | null;
  lat: number | null;
  lng: number | null;
}

// Campos que el artesano (o el admin) puede editar.
export type TallerEditable = Partial<Omit<Taller, 'id'>>;

// Opción de taller para selectores y filtros (catálogo, foro, admin).
export interface OpcionTaller {
  id: number;
  nombre: string;
}
