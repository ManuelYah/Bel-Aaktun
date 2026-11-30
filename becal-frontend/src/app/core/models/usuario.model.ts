export type Rol = 'ADMIN' | 'ARTESANO';

export interface User {
  id: number;
  nombre: string;
  email: string;
  taller_id?: number | null;
  rol?: Rol;
}

export interface AuthResponse {
  message?: string;
  token: string;
  /** Momento en que vence la sesión (segundos desde 1970). */
  expires_at: number;
  user: User;
}

export interface Credenciales {
  email: string;
  password: string;
}
