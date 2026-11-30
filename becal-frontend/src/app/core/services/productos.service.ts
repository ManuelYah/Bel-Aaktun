import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../api.config';
import { Artesania } from '../models/artesania.model';
import { GuardarProductoPayload, Producto } from '../models/producto.model';

@Injectable({
  providedIn: 'root'
})
export class ProductosService {
  private readonly apiUrl = `${API_URL}/productos`;

  constructor(private http: HttpClient) {}

  /** Catálogo público con todos los productos. */
  listar(): Observable<Artesania[]> {
    return this.http.get<Artesania[]>(this.apiUrl);
  }

  listarPorTaller(tallerId: number): Observable<Producto[]> {
    return this.http.get<Producto[]>(`${this.apiUrl}/taller/${tallerId}`);
  }

  crear(payload: GuardarProductoPayload): Observable<unknown> {
    return this.http.post(this.apiUrl, payload);
  }

  actualizar(id: number, payload: GuardarProductoPayload): Observable<unknown> {
    return this.http.put(`${this.apiUrl}/${id}`, payload);
  }

  eliminar(id: number): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }
}
