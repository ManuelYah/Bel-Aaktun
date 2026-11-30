// Solicitud de apartado de un producto, gestionada desde el panel del artesano (features/dashboard).
export interface Apartado {
  id: number;
  producto_id: number;
  nombre_pieza?: string;
  nombre_cliente: string;
  email_cliente: string;
  telefono_cliente: string;
  cantidad: number;
  estado: string;
  respuesta_artesano?: string;
}

// Datos que el visitante envía al apartar un producto (features/catalogo).
export interface NuevoApartado {
  producto_id: number;
  taller_id?: number;
  nombre_cliente: string;
  email_cliente: string;
  telefono_cliente: string;
  cantidad: number;
  /** Campo trampa anti-bots (siempre vacío para las personas). */
  website?: string;
}
