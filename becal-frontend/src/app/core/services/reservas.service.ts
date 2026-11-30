import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../api.config';
import { Reserva } from '../models/reserva.model';
import { CambioEstadoSolicitud, RespuestaSolicitud } from '../models/solicitud.model';

@Injectable({
  providedIn: 'root'
})
export class ReservasService {
  private readonly apiUrl = `${API_URL}/reservas`;

  constructor(private http: HttpClient) {}

  crear(reserva: Reserva & { website?: string }): Observable<RespuestaSolicitud> {
    return this.http.post<RespuestaSolicitud>(this.apiUrl, reserva);
  }

  listarPorTaller(tallerId: number): Observable<Reserva[]> {
    return this.http.get<Reserva[]>(`${this.apiUrl}/taller/${tallerId}`);
  }

  actualizarEstado(id: number, cambio: CambioEstadoSolicitud): Observable<unknown> {
    return this.http.patch(`${this.apiUrl}/${id}`, cambio);
  }

  eliminar(id: number): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }
}
