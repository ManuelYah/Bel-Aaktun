// Producto del catálogo tal como lo administra el artesano (features/dashboard).
export interface Producto {
  id?: number;                 // Ausente mientras se captura un producto nuevo
  nombre_pieza: string;
  descripcion: string;
  precio: number;
  calidad: string;
  imagen_url?: string;
  imagenes: string[];
}

// Cuerpo que se envía al crear o editar un producto.
export interface GuardarProductoPayload extends Omit<Producto, 'id'> {
  artesano_id: number;
  taller_id: number;
}
