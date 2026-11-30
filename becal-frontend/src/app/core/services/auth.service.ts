import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { API_URL } from '../api.config';
import { AuthResponse, Credenciales, User } from '../models/usuario.model';

const CLAVE_TOKEN = 'bel_token';
const CLAVE_USUARIO = 'bel_user';
const CLAVE_EXPIRA = 'bel_expires';
/** El dashboard del artesano lee la sesión de esta clave. */
const CLAVE_SESION_ARTESANO = 'usuario';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private apiUrl = API_URL;

  // Señales de Angular para un manejo reactivo del estado del usuario
  currentUser = signal<User | null>(this.getUserFromStorage());

  constructor(private http: HttpClient, private router: Router) {}

  login(credentials: Credenciales): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/auth/login`, credentials).pipe(
      tap((response) => {
        localStorage.setItem(CLAVE_TOKEN, response.token);
        localStorage.setItem(CLAVE_EXPIRA, String(response.expires_at));
        localStorage.setItem(CLAVE_USUARIO, JSON.stringify(response.user));
        localStorage.setItem(CLAVE_SESION_ARTESANO, JSON.stringify(response.user));
        this.currentUser.set(response.user);
      })
    );
  }

  /** Cambia la contraseña de la sesión actual. */
  cambiarPassword(actual: string, nueva: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/auth/password`, { actual, nueva });
  }

  /** Envía por correo el enlace para crear una contraseña nueva. */
  solicitarRecuperacion(email: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/auth/recuperar`, { email });
  }

  /** Crea la contraseña nueva con el token del enlace. */
  restablecerPassword(token: string, password: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/auth/restablecer`, { token, password });
  }

  logout(): void {
    localStorage.removeItem(CLAVE_TOKEN);
    localStorage.removeItem(CLAVE_EXPIRA);
    localStorage.removeItem(CLAVE_USUARIO);
    localStorage.removeItem(CLAVE_SESION_ARTESANO);
    this.currentUser.set(null);
    this.router.navigate(['/login']);
  }

  isLoggedIn(): boolean {
    if (!this.getToken()) {
      return false;
    }
    const expira = Number(localStorage.getItem(CLAVE_EXPIRA));
    return !expira || Date.now() / 1000 < expira;
  }

  isAdmin(): boolean {
    return this.currentUser()?.rol === 'ADMIN' && this.isLoggedIn();
  }

  getToken(): string | null {
    const token = localStorage.getItem(CLAVE_TOKEN);
    // Las sesiones guardadas por la versión anterior no tenían un token real.
    return token && token !== 'undefined' ? token : null;
  }

  private getUserFromStorage(): User | null {
    try {
      const user = localStorage.getItem(CLAVE_USUARIO);
      return user ? (JSON.parse(user) as User) : null;
    } catch {
      return null;
    }
  }
}
