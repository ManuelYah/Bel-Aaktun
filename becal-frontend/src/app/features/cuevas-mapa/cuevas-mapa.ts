import { Component, AfterViewInit, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import * as L from 'leaflet';
import { CrearReserva } from '../reserva/reserva';
import { Router } from '@angular/router';
import { ForoService } from '../../core/services/foro-talleres.service';
import { TalleresService } from '../../core/services/talleres.service';
import { ResumenCalificacion } from '../../core/models/foro.model';
import { Taller } from '../../core/models/taller.model';
import { TPipe } from '../../shared/i18n/t.pipe';

/** Evita que un texto editado por un artesano se interprete como HTML en el popup. */
function escaparHtml(valor: unknown): string {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

@Component({
  selector: 'app-cuevas-mapa',
  standalone: true,
  imports: [CommonModule, CrearReserva, TPipe],
  templateUrl: './cuevas-mapa.html',
  styleUrl: './cuevas-mapa.css'
})
export class Cuevasmapa implements OnInit, AfterViewInit, OnDestroy {
  private map?: L.Map;
  private markers: L.Marker[] = [];
  private marcadoresPorId = new Map<number, L.Marker>();

  /** Talleres que vienen de la base de datos (GET /api/talleres). */
  cuevas: Taller[] = [];
  cargando = true;
  errorCarga = '';

  /** Taller resaltado en la lista (el último que se abrió). */
  cuevaActivaId: number | null = null;

  // Resumen de calificaciones por taller_id desde el foro
  resumenCalificaciones: Record<number, ResumenCalificacion> = {};

  // Modal de reserva
  mostrarModalReserva = false;
  tallerSeleccionado: Taller | null = null;

  constructor(
    private cdr: ChangeDetectorRef,
    private router: Router,
    private foroService: ForoService,
    private talleresService: TalleresService
  ) {}

  ngOnInit(): void {
    this.cargarTalleres();
    this.cargarResumenCalificaciones();
  }

  ngAfterViewInit(): void {
    this.initMap();
  }

  ngOnDestroy(): void {
    this.map?.remove();
  }

  cargarTalleres(): void {
    this.cargando = true;
    this.errorCarga = '';
    this.talleresService.listar().subscribe({
      next: (talleres) => {
        this.cuevas = talleres;
        this.cargando = false;
        this.renderMarkers();
        this.cdr.markForCheck();
      },
      error: () => {
        this.cargando = false;
        this.errorCarga = 'No pudimos cargar los talleres. Revisa tu conexión e intenta de nuevo.';
        this.cdr.markForCheck();
      }
    });
  }

  cargarResumenCalificaciones(): void {
    this.foroService.obtenerResumenCalificaciones().subscribe({
      next: (res) => {
        this.resumenCalificaciones = res || {};
        this.renderMarkers();
        this.cdr.markForCheck();
      },
      error: (err) => console.error('Error cargando calificaciones del foro en mapa:', err)
    });
  }

  getPromedio(cueva: Taller): number {
    return Number(this.resumenCalificaciones[cueva.id]?.promedio_calificacion ?? 0);
  }

  getTotalResenas(cueva: Taller): number {
    return Number(this.resumenCalificaciones[cueva.id]?.total_resenas ?? 0);
  }

  tieneUbicacion(cueva: Taller): boolean {
    return cueva.lat !== null && cueva.lng !== null;
  }

  irAlForo(tallerId?: number): void {
    if (tallerId) {
      this.router.navigate(['/foro-talleres'], { queryParams: { tallerId } });
    } else {
      this.router.navigate(['/foro-talleres']);
    }
  }

  abrirReserva(cueva: Taller): void {
    this.tallerSeleccionado = cueva;
    this.mostrarModalReserva = true;
  }

  cerrarModal(): void {
    this.mostrarModalReserva = false;
    this.tallerSeleccionado = null;
  }

  private initMap(): void {
    this.map = L.map('mapa-cuevas').setView([20.4395, -90.0275], 15);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap'
    }).addTo(this.map);

    this.renderMarkers();
  }

  private renderMarkers(): void {
    if (!this.map) return;
    const mapa = this.map;
    this.markers.forEach((m) => m.remove());
    this.markers = [];
    this.marcadoresPorId.clear();

    const customIcon = L.icon({
      iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
      iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
      shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      iconSize: [25, 41],
      iconAnchor: [12, 41],
      popupAnchor: [1, -34],
      shadowSize: [41, 41]
    });

    const conUbicacion = this.cuevas.filter((c) => this.tieneUbicacion(c));
    conUbicacion.forEach((cueva) => {
      const total = this.getTotalResenas(cueva);
      const promedio = this.getPromedio(cueva).toFixed(1);
      const ratingHtml = total > 0
        ? `<span class="pill-rating">★ ${promedio} (${total})</span>`
        : `<span class="pill-rating sin-resenas">★ Nuevo</span>`;
      const whatsapp = (cueva.telefono_whatsapp || '').replace(/\D/g, '');

      const popupDiv = document.createElement('div');
      popupDiv.className = 'popup-cueva';
      popupDiv.innerHTML = `
        ${cueva.imagen_url ? `<img src="${escaparHtml(cueva.imagen_url)}" alt="${escaparHtml(cueva.nombre_taller)}">` : ''}
        <div class="popup-cuerpo">
          <div class="popup-titulo">
            <h4>${escaparHtml(cueva.nombre_taller)}</h4>
            ${ratingHtml}
          </div>
          ${cueva.artesano_encargado ? `<p><strong>Encargado:</strong> ${escaparHtml(cueva.artesano_encargado)}</p>` : ''}
          ${cueva.horario ? `<p><strong>Horario:</strong> ${escaparHtml(cueva.horario)}</p>` : ''}
          ${cueva.precio_promedio ? `<p class="popup-precio">Desde $${escaparHtml(cueva.precio_promedio)} MXN</p>` : ''}
          <div class="popup-acciones">
            <button id="btn-reserva-${cueva.id}" type="button" class="btn btn-verde btn-sm btn-bloque">📅 Reservar visita</button>
            ${whatsapp ? `<a href="https://wa.me/${whatsapp}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm btn-bloque">💬 WhatsApp</a>` : ''}
          </div>
        </div>
      `;

      const marker = L.marker([cueva.lat as number, cueva.lng as number], { icon: customIcon })
        .addTo(mapa)
        .bindPopup(popupDiv, { maxWidth: 250, minWidth: 230 });

      marker.on('popupopen', () => {
        // Leaflet vive fuera de Angular (y la app no usa zone.js): hay que avisar del cambio.
        this.cuevaActivaId = cueva.id;
        this.cdr.markForCheck();
        const btn = document.getElementById(`btn-reserva-${cueva.id}`);
        if (btn) {
          btn.onclick = () => {
            this.abrirReserva(cueva);
            this.cdr.markForCheck();
          };
        }
      });

      this.markers.push(marker);
      this.marcadoresPorId.set(cueva.id, marker);
    });

    // Encuadra todos los talleres la primera vez que llegan.
    if (conUbicacion.length > 1 && !this.cuevaActivaId) {
      mapa.fitBounds(L.latLngBounds(conUbicacion.map((c) => [c.lat as number, c.lng as number])), { padding: [40, 40] });
    }
  }

  /** Clic en la lista: vuela al taller y despliega su tarjeta (popup) en el mapa. */
  seleccionarCueva(cueva: Taller): void {
    this.cuevaActivaId = cueva.id;
    if (!this.map || !this.tieneUbicacion(cueva)) return;
    this.map.flyTo([cueva.lat as number, cueva.lng as number], 17, { duration: 1.2 });
    this.map.once('moveend', () => this.marcadoresPorId.get(cueva.id)?.openPopup());
    // En móvil el mapa queda arriba de la lista: sube hasta él para ver la tarjeta.
    if (window.matchMedia('(max-width: 900px)').matches) {
      document.getElementById('mapa-cuevas')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }
}
