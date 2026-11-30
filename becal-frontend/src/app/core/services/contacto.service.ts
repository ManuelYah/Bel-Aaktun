import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../api.config';
import { NuevoMensajeContacto, RespuestaContacto } from '../models/contacto.model';

@Injectable({
  providedIn: 'root'
})
export class ContactoService {
  private readonly apiUrl = `${API_URL}/contacto`;

  constructor(private http: HttpClient) {}

  /** Guarda el mensaje para que lo vea el administrador en su panel. */
  enviarMensaje(mensaje: NuevoMensajeContacto): Observable<RespuestaContacto> {
    return this.http.post<RespuestaContacto>(this.apiUrl, mensaje);
  }
}
