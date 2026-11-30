import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../api.config';
import { Apartado, NuevoApartado } from '../models/apartado.model';
import { CambioEstadoSolicitud, RespuestaSolicitud } from '../models/solicitud.model';

@Injectable({
  providedIn: 'root'
})
export class ApartadosService {
  private readonly apiUrl = `${API_URL}/apartados`;

  constructor(private http: HttpClient) {}

  crear(apartado: NuevoApartado): Observable<RespuestaSolicitud> {
    return this.http.post<RespuestaSolicitud>(this.apiUrl, apartado);
  }

  listarPorTaller(tallerId: number): Observable<Apartado[]> {
    return this.http.get<Apartado[]>(`${this.apiUrl}/taller/${tallerId}`);
  }

  actualizarEstado(id: number, cambio: CambioEstadoSolicitud): Observable<unknown> {
    return this.http.patch(`${this.apiUrl}/${id}`, cambio);
  }

  eliminar(id: number): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }
}
