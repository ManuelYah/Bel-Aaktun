export interface ComentarioForo {
  id: number;
  taller_id: number;
  nombre_taller: string;
  calificacion: number;
  titulo: string;
  descripcion: string;
  fotos: string[];
}

export interface CrearComentarioPayload {
  folio: string;
  nombre: string;
  contacto: string;
  calificacion: number;
  titulo: string;
  descripcion: string;
  fotos: File[];
}

export interface EditarComentarioPayload {
  folio: string;
  contacto: string;
  calificacion: number;
  titulo: string;
  descripcion: string;
  fotos?: File[];
}

// Respuesta de POST/PUT /api/foro/comentarios.
export interface RespuestaComentario {
  mensaje: string;
  estado: 'PENDIENTE';
  id?: number;
  taller_id?: number;
}

export interface ResumenCalificacion {
  promedio_calificacion: number;
  total_resenas: number;
}
