import { Component, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SeguimientoService } from '../../core/services/seguimiento.service';
import { ResultadoSeguimiento } from '../../core/models/seguimiento.model';
import { TPipe } from '../../shared/i18n/t.pipe';

@Component({
  selector: 'app-seguimiento',
  standalone: true,
  imports: [CommonModule, FormsModule, TPipe],
  templateUrl: './seguimiento.html',
  styleUrls: ['./seguimiento.css']
})
export class Seguimiento {
  terminoBusqueda = '';
  folioBusqueda = '';
  cargando = false;
  datosBrutos: ResultadoSeguimiento | null = null;
  mensajeError = '';

  // Modal de Detalle
  itemSeleccionado: any = null;
  confirmandoCancelacion = false;
  cancelando = false;
  mensajeCancelacion = '';

  // Filtros y Paginación
  filtroTipo: 'todos' | 'reservas' | 'apartados' = 'todos';
  filtroOrden: 'reciente' | 'antiguo' = 'reciente';
  filtroTaller: string = '';
  filtroEstado: string = '';
  limiteVisible: number = 5;

  constructor(
    private seguimientoService: SeguimientoService,
    private cdr: ChangeDetectorRef
  ) {}

  buscarSeguimiento(): void {
    if (!this.terminoBusqueda.trim()) {
      this.mensajeError = 'Ingresa el correo o el teléfono con el que hiciste tu reserva o apartado.';
      this.cdr.detectChanges();
      return;
    }

    this.cargando = true;
    this.mensajeError = '';
    this.datosBrutos = null;
    this.limiteVisible = 5;
    this.cdr.detectChanges();

    this.seguimientoService.buscar(this.terminoBusqueda, this.folioBusqueda).subscribe({
      next: (res: any) => {
        this.datosBrutos = res;
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.cargando = false;
        this.mensajeError = err.error?.error || 'No se encontraron registros.';
        this.cdr.detectChanges();
      }
    });
  }

  abrirDetalle(item: any): void {
    this.itemSeleccionado = item;
    this.confirmandoCancelacion = false;
    this.mensajeCancelacion = '';
    this.cdr.detectChanges();
  }

  cerrarDetalle(): void {
    this.itemSeleccionado = null;
    this.confirmandoCancelacion = false;
    this.cdr.detectChanges();
  }

  /** Folio legible de un resultado, ej. RES-007. */
  folioDe(item: any): string {
    const prefijo = item.tipoElemento === 'reserva' ? 'RES' : 'APT';
    return `${prefijo}-${String(item.data.id).padStart(3, '0')}`;
  }

  /** Se puede cancelar mientras siga pendiente o confirmada. */
  sePuedeCancelar(item: any): boolean {
    const estado = (item?.data?.estado || '').toLowerCase();
    return !['cancelada', 'cancelado', 'rechazada', 'rechazado', 'completada', 'completado'].includes(estado);
  }

  cancelarSolicitud(): void {
    const item = this.itemSeleccionado;
    if (!item) return;
    this.cancelando = true;
    this.mensajeCancelacion = '';
    this.cdr.detectChanges();

    this.seguimientoService.cancelar(this.folioDe(item), this.terminoBusqueda).subscribe({
      next: (res) => {
        item.data.estado = res.estado;
        item.data.respuesta_artesano = 'Cancelada por el visitante.';
        this.cancelando = false;
        this.confirmandoCancelacion = false;
        this.mensajeCancelacion = res.message;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.cancelando = false;
        this.mensajeCancelacion = err.error?.error || 'No se pudo cancelar. Intenta de nuevo.';
        this.cdr.detectChanges();
      }
    });
  }

  get talleresDisponibles(): string[] {
    if (!this.datosBrutos) return [];
    const talleresSet = new Set<string>();
    [...(this.datosBrutos.reservas || []), ...(this.datosBrutos.apartados || [])].forEach(item => {
      if (item.nombre_taller) talleresSet.add(item.nombre_taller);
    });
    return Array.from(talleresSet);
  }

  get resultadosFiltrados() {
    if (!this.datosBrutos) return [];
    let lista: { tipoElemento: string, data: any }[] = [];

    if (this.filtroTipo === 'todos' || this.filtroTipo === 'reservas') {
      (this.datosBrutos.reservas || []).forEach((r: any) => lista.push({ tipoElemento: 'reserva', data: r }));
    }
    if (this.filtroTipo === 'todos' || this.filtroTipo === 'apartados') {
      (this.datosBrutos.apartados || []).forEach((ap: any) => lista.push({ tipoElemento: 'apartado', data: ap }));
    }
    if (this.filtroTaller) {
      lista = lista.filter(item => item.data.nombre_taller === this.filtroTaller);
    }
    if (this.filtroEstado) {
      lista = lista.filter(item => item.data.estado?.toLowerCase() === this.filtroEstado.toLowerCase());
    }

    lista.sort((a, b) => {
      const idA = a.data.id || 0;
      const idB = b.data.id || 0;
      return this.filtroOrden === 'reciente' ? idB - idA : idA - idB;
    });

    return lista;
  }

  get resultadosPaginados() {
    return this.resultadosFiltrados.slice(0, this.limiteVisible);
  }

  cargarMas(): void {
    this.limiteVisible += 5;
    this.cdr.detectChanges();
  }
}