import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Artesania } from '../../core/models/artesania.model';
import { OpcionTaller } from '../../core/models/taller.model';
import { ResumenCalificacion } from '../../core/models/foro.model';
import { NuevoApartado } from '../../core/models/apartado.model';
import { ForoService } from '../../core/services/foro-talleres.service';
import { ProductosService } from '../../core/services/productos.service';
import { ApartadosService } from '../../core/services/apartados.service';
import { RevealDirective } from '../../shared/directives/reveal.directive';
import { TPipe } from '../../shared/i18n/t.pipe';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-catalogo',
  standalone: true,
  imports: [CommonModule, FormsModule, RevealDirective, TPipe, RouterLink],
  templateUrl: './catalogo.html',
  styleUrls: ['./catalogo.css']
})
export class catalogo implements OnInit {
  artesanias: Artesania[] = [];
  filteredArtesanias: Artesania[] = [];
  talleres: OpcionTaller[] = [];
  calidadesDisponibles: string[] = [];
  resumenCalificaciones: Record<number, ResumenCalificacion> = {};
  cargando: boolean = true;

  // Filtros
  tallerSeleccionado: string = 'todos';
  calidadSeleccionada: string = 'todas';
  ordenPrecio: string = 'sin_orden';
  ordenFecha: string = 'recientes';

  // Modales
  productoSeleccionado: Artesania | null = null;
  mostrarModalDetalles: boolean = false;
  mostrarModalApartado: boolean = false;

  // Formulario para apartar
  formularioApartado = {
    nombre_cliente: '',
    email_cliente: '',
    telefono_cliente: '',
    cantidad: 1,
    website: '' // campo trampa anti-bots
  };
  enviandoApartado = false;
  errorApartado = '';

  constructor(
    private productosService: ProductosService,
    private apartadosService: ApartadosService,
    private cdr: ChangeDetectorRef,
    private foroService: ForoService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.cargarResumenCalificaciones();
    this.cargarProductos();
  }

  irAlForo(): void {
    this.router.navigate(['/foro-talleres']);
  }

  cargarResumenCalificaciones(): void {
    this.foroService.obtenerResumenCalificaciones().subscribe({
      next: (res) => {
        this.resumenCalificaciones = res || {};
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error cargando calificaciones del foro en catálogo:', err);
      }
    });
  }

  getPromedioItem(item: Artesania): number {
    return Number(this.resumenCalificaciones[item.taller_id]?.promedio_calificacion ?? 0);
  }

  getTotalResenasItem(item: Artesania): number {
    return Number(this.resumenCalificaciones[item.taller_id]?.total_resenas ?? 0);
  }

  cargarProductos(): void {
    this.cargando = true;
    this.productosService.listar().subscribe({
      next: (data) => {
        this.artesanias = data || [];
        this.extraerTalleresUnicos(this.artesanias);
        this.extraerCalidadesUnicas(this.artesanias);
        this.aplicarFiltros();
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error cargando catálogo:', err);
        this.cargando = false;
        this.cdr.detectChanges();
      }
    });
  }

  extraerTalleresUnicos(data: Artesania[]): void {
    const mapaTalleres = new Map<number, OpcionTaller>();
    data.forEach((item) => {
      const tallerId = item.taller_id;
      const nombreTaller = item.nombre_taller || 'Taller Artesanal';

      if (tallerId && !mapaTalleres.has(tallerId)) {
        mapaTalleres.set(tallerId, { id: tallerId, nombre: nombreTaller });
      }
    });
    this.talleres = Array.from(mapaTalleres.values());
  }

  extraerCalidadesUnicas(data: Artesania[]): void {
    const mapaCalidades = new Map<string, string>();
    data.forEach((item) => {
      const calidadRaw = (item.calidad || '').trim();
      if (calidadRaw) {
        const clave = calidadRaw.toLowerCase();
        if (!mapaCalidades.has(clave)) {
          mapaCalidades.set(clave, calidadRaw);
        }
      }
    });
    this.calidadesDisponibles = Array.from(mapaCalidades.values());
  }

  private obtenerPrecioNumero(item: Artesania): number {
    const num = Number(item.precio ?? 0);
    return Number.isNaN(num) ? 0 : num;
  }

  aplicarFiltros(): void {
    let resultado = [...this.artesanias];

    // 1. Filtrar por Taller
    if (this.tallerSeleccionado !== 'todos') {
      const idTaller = Number(this.tallerSeleccionado);
      resultado = resultado.filter((item) => item.taller_id === idTaller);
    }

    // 2. Filtrar por Calidad
    if (this.calidadSeleccionada !== 'todas') {
      const objetivo = this.calidadSeleccionada.trim().toLowerCase();
      resultado = resultado.filter((item) => {
        const calidadItem = (item.calidad || '').trim().toLowerCase();
        return calidadItem === objetivo;
      });
    }

    // 3. Ordenar por Precio o por Fecha (sin que se pisen entre sí)
    if (this.ordenPrecio === 'menor_mayor') {
      resultado.sort((a, b) => this.obtenerPrecioNumero(a) - this.obtenerPrecioNumero(b));
    } else if (this.ordenPrecio === 'mayor_menor') {
      resultado.sort((a, b) => this.obtenerPrecioNumero(b) - this.obtenerPrecioNumero(a));
    } else if (this.ordenFecha === 'antiguos') {
      resultado.sort((a, b) => a.id - b.id);
    } else {
      resultado.sort((a, b) => b.id - a.id);
    }

    this.filteredArtesanias = resultado;
    this.cdr.detectChanges();
  }

  limpiarFiltros(): void {
    this.tallerSeleccionado = 'todos';
    this.calidadSeleccionada = 'todas';
    this.ordenPrecio = 'sin_orden';
    this.ordenFecha = 'recientes';
    this.aplicarFiltros();
  }

  // --- Gestión de Modales ---
  abrirDetalles(item: Artesania): void {
    this.productoSeleccionado = item;
    this.mostrarModalDetalles = true;
    this.cdr.detectChanges();
  }

  cerrarModales(): void {
    this.mostrarModalDetalles = false;
    this.mostrarModalApartado = false;
    this.productoSeleccionado = null;
    this.resetFormularioApartado();
    this.cdr.detectChanges();
  }

  abrirFormularioApartado(): void {
    this.mostrarModalDetalles = false;
    this.mostrarModalApartado = true;
    this.cdr.detectChanges();
  }

  resetFormularioApartado(): void {
    this.formularioApartado = {
      nombre_cliente: '',
      email_cliente: '',
      telefono_cliente: '',
      cantidad: 1,
      website: ''
    };
    this.errorApartado = '';
    this.enviandoApartado = false;
  }

  confirmarApartado(): void {
    if (!this.productoSeleccionado) return;
    if (!this.formularioApartado.nombre_cliente || !this.formularioApartado.telefono_cliente) {
      this.errorApartado = 'Completa tu nombre y teléfono para que el taller pueda contactarte.';
      return;
    }
    this.errorApartado = '';
    this.enviandoApartado = true;

    const payload: NuevoApartado = {
      producto_id: this.productoSeleccionado.id,
      taller_id: this.productoSeleccionado.taller_id,
      ...this.formularioApartado
    };

    this.apartadosService.crear(payload).subscribe({
      next: (response) => {
        this.enviandoApartado = false;
        alert(
          `¡Solicitud de apartado registrada con éxito!\n\n` +
          `Número de Folio: ${response.folio}\n\n` +
          `Hemos enviado un correo de confirmación a tu e-mail (${this.formularioApartado.email_cliente || 'registrado'}). ` +
          `Por favor espera a que el taller o artesano revise la disponibilidad de stock o tiempo de fabricación para confirmar o rechazar tu petición.`
        );
        this.cerrarModales();
      },
      error: (err) => {
        console.error('Error al apartar producto:', err);
        this.enviandoApartado = false;
        this.errorApartado = err?.error?.error || 'Hubo un error al procesar la solicitud de apartado. Por favor intenta de nuevo.';
        this.cdr.detectChanges();
      }
    });
  }
}