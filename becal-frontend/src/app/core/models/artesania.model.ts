// Producto tal como lo devuelve GET /api/productos.
// Lo usan el catálogo público (features/catalogo) y el panel de administración (features/admin).
export interface Artesania {
  id: number;
  taller_id: number;
  nombre_taller: string | null;   // null si el taller ya no existe
  nombre_pieza: string;
  descripcion: string | null;
  precio: number;
  calidad: string;
  imagen_url: string;             // Primera foto, o '' si no tiene
  // Datos del taller (vienen del JOIN con artesanias; null si el taller no existe)
  artesano_encargado: string | null;
  telefono_whatsapp: string | null;
  google_maps_url: string | null;
}
