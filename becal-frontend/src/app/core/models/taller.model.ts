export interface Taller {
  id: number;
  nombre_taller: string;
  artesano_encargado: string;
  calidad_partidas: string;
  precio_promedio: number;
  telefono_whatsapp: string;
  google_maps_url: string;
  imagen_url: string;
  promedio_calificacion: number;
  total_resenas: number;
}

// Opción de taller para selectores y filtros (features/catalogo y features/foro_talleres).
export interface OpcionTaller {
  id: number;
  nombre: string;
}

// Taller ubicado en el mapa de cuevas (features/cuevas-mapa).
export interface CuevaTaller {
  id: number;
  nombre_taller: string;
  artesano_encargado: string;
  precio_promedio: number;
  telefono_whatsapp: string;
  google_maps_url: string;
  imagen_url: string;
  horario: string;
  lat: number;
  lng: number;
}
