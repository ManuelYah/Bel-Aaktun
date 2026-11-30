import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, shareReplay } from 'rxjs';
import { API_URL } from '../api.config';
import { OpcionTaller, Taller, TallerEditable } from '../models/taller.model';

@Injectable({
  providedIn: 'root'
})
export class TalleresService {
  private readonly apiUrl = `${API_URL}/talleres`;
  private cache$?: Observable<Taller[]>;

  constructor(private http: HttpClient) {}

  /** Lista pública (se pide una vez por sesión; `recargar` la vuelve a pedir). */
  listar(recargar = false): Observable<Taller[]> {
    if (!this.cache$ || recargar) {
      this.cache$ = this.http.get<Taller[]>(this.apiUrl).pipe(shareReplay(1));
    }
    return this.cache$;
  }

  opciones(): Observable<OpcionTaller[]> {
    return this.listar().pipe(map((talleres) => talleres.map((t) => ({ id: t.id, nombre: t.nombre_taller }))));
  }

  obtener(id: number): Observable<Taller> {
    return this.http.get<Taller>(`${this.apiUrl}/${id}`);
  }

  actualizar(id: number, cambios: TallerEditable): Observable<Taller> {
    this.cache$ = undefined;
    return this.http.put<Taller>(`${this.apiUrl}/${id}`, cambios);
  }

  crear(datos: TallerEditable): Observable<Taller> {
    this.cache$ = undefined;
    return this.http.post<Taller>(this.apiUrl, datos);
  }
}
