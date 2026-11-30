import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../api.config';
import { ResultadoSeguimiento } from '../models/seguimiento.model';

@Injectable({
  providedIn: 'root'
})
export class SeguimientoService {
  private readonly apiUrl = `${API_URL}/seguimiento`;

  constructor(private http: HttpClient) {}

  /** Busca reservas y apartados por correo/teléfono y, opcionalmente, folio. */
  buscar(contacto: string, folio: string): Observable<ResultadoSeguimiento> {
    return this.http.post<ResultadoSeguimiento>(this.apiUrl, { contacto, folio });
  }

  /** El visitante cancela su reserva o apartado (se valida con su correo o teléfono). */
  cancelar(folio: string, contacto: string): Observable<{ message: string; estado: string }> {
    return this.http.post<{ message: string; estado: string }>(`${this.apiUrl}/cancelar`, { folio, contacto });
  }
}
