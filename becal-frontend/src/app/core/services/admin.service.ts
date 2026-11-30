import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../api.config';
import {
  ArtesanoAdmin,
  EstadisticasAdmin,
  EstadoMensaje,
  EstadoResena,
  FiltroMensaje,
  FiltroResena,
  MensajeContacto,
  NuevoArtesano,
  ResenaAdmin,
  ResumenAdmin,
  SolicitudAdmin,
  TipoSolicitud
} from '../models/admin.model';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly base = `${API_URL}/admin`;

  constructor(private http: HttpClient) {}

  resumen(): Observable<ResumenAdmin> {
    return this.http.get<ResumenAdmin>(`${this.base}/resumen`);
  }

  resenas(estado: FiltroResena): Observable<ResenaAdmin[]> {
    return this.http.get<ResenaAdmin[]>(`${this.base}/comentarios`, {
      params: new HttpParams().set('estado', estado)
    });
  }

  moderarResena(id: number, estado: EstadoResena, motivo = ''): Observable<unknown> {
    return this.http.patch(`${this.base}/comentarios/${id}`, { estado, motivo });
  }

  eliminarResena(id: number): Observable<unknown> {
    return this.http.delete(`${this.base}/comentarios/${id}`);
  }

  mensajes(estado: FiltroMensaje): Observable<MensajeContacto[]> {
    return this.http.get<MensajeContacto[]>(`${this.base}/mensajes`, {
      params: new HttpParams().set('estado', estado)
    });
  }

  actualizarMensaje(id: number, estado: EstadoMensaje): Observable<unknown> {
    return this.http.patch(`${this.base}/mensajes/${id}`, { estado });
  }

  eliminarMensaje(id: number): Observable<unknown> {
    return this.http.delete(`${this.base}/mensajes/${id}`);
  }

  // ---- Artesanos
  artesanos(): Observable<ArtesanoAdmin[]> {
    return this.http.get<ArtesanoAdmin[]>(`${this.base}/artesanos`);
  }

  crearArtesano(datos: NuevoArtesano): Observable<ArtesanoAdmin> {
    return this.http.post<ArtesanoAdmin>(`${this.base}/artesanos`, datos);
  }

  cambiarPasswordArtesano(id: number, password: string): Observable<unknown> {
    return this.http.post(`${this.base}/artesanos/${id}/password`, { password });
  }

  // ---- Reservas y apartados de todos los talleres
  solicitudes(tipo: TipoSolicitud, tallerId?: number | null): Observable<SolicitudAdmin[]> {
    let params = new HttpParams().set('tipo', tipo);
    if (tallerId) {
      params = params.set('taller_id', String(tallerId));
    }
    return this.http.get<SolicitudAdmin[]>(`${this.base}/solicitudes`, { params });
  }

  // ---- Estadísticas
  estadisticas(): Observable<EstadisticasAdmin> {
    return this.http.get<EstadisticasAdmin>(`${this.base}/estadisticas`);
  }
}
