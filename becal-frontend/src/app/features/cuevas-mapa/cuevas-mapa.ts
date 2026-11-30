import { Component, AfterViewInit, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import * as L from 'leaflet';
import { CrearReserva } from '../reserva/reserva'; // Ajusta la ruta si es necesario
import { Router } from '@angular/router';
import { ForoService } from '../../core/services/foro-talleres.service';
import { ResumenCalificacion } from '../../core/models/foro.model';
import { CuevaTaller } from '../../core/models/taller.model';

@Component({
  selector: 'app-cuevas-mapa',
  standalone: true,
  imports: [CommonModule, CrearReserva],
  templateUrl: './cuevas-mapa.html',
  styleUrl: './cuevas-mapa.css'
})
export class Cuevasmapa implements OnInit, AfterViewInit {
  private map!: L.Map;
  private markers: L.Marker[] = [];
  private marcadoresPorId = new Map<number, L.Marker>();

  /** Taller resaltado en la lista (el último que se abrió). */
  cuevaActivaId: number | null = null;

  // Resumen de calificaciones por taller_id desde el foro
  resumenCalificaciones: Record<number, ResumenCalificacion> = {};

  // Variables de estado para gestionar el modal de reserva
  mostrarModalReserva: boolean = false;
  tallerSeleccionado: CuevaTaller | null = null;

  constructor(
    private cdr: ChangeDetectorRef,
    private router: Router,
    private foroService: ForoService
  ) {}

  cuevas: CuevaTaller[] = [
    {
      id: 1,
      nombre_taller: 'Artesanias Ricardo Acosta',
      artesano_encargado: 'Ricardo Acosta',
      precio_promedio: 100,
      telefono_whatsapp: '529992277909',
      google_maps_url: 'https://maps.app.goo.gl/dguMn9L9PYLcLREi6',
      imagen_url: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSDO0b1bEzwdZq4GCvJZTGbjHhVErj_UVu-MpehuWydKA&s=10',
      horario: '9:00 AM - 7:00 PM',
      lat: 20.430735820229135,
      lng: -90.02735604098405
    },
    {
      id: 2,
      nombre_taller: 'Artesania Antonio Acosta',
      artesano_encargado: 'Don Antonio Acosta',
      precio_promedio: 120,
      telefono_whatsapp: '529994507266',
      google_maps_url: 'https://maps.google.com/?q=Artesania+Antonio+Acosta+Becal+Campeche',
      imagen_url: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQXfdJa8RAdTsYZDXpn2DCIB0PE8l63xCtad9umnuyb0w&s=10',
      horario: '9:00 AM - 8:00 PM',
      lat: 20.444790371142204,
      lng: -90.03168610015517
    },
    {
      id: 3,
      nombre_taller: 'La casa de los sombreros Jipijapa',
      artesano_encargado: 'Taller Familiar Jipijapa',
      precio_promedio: 100,
      telefono_whatsapp: '529991416730',
      google_maps_url: 'https://maps.google.com/?q=La+casa+de+los+sombreros+Jipijapa+Becal',
      imagen_url: 'https://lh3.googleusercontent.com/grass-cs/AABkmLczeMIG75X6-9LP9l1AZ3-nFhkUgq-xsXALahyL6RvpXyg2mlZq9-pV6NwOlUBUHl8RIs53h8hD6m82CK4kNQ1EdHDH5mH0TJcOaH5rsOlIchcJ2e6CXV1RvjfjHaG_MeS_KQu51NaEpVCj=w426-h240-k-no',
      horario: '9:00 AM - 8:00 PM',
      lat: 20.442850126392173,
      lng: -90.02753739344516
    },
    {
      id: 4,
      nombre_taller: 'Artesanias HANS',
      artesano_encargado: 'Don Hansel Pech',
      precio_promedio: 120,
      telefono_whatsapp: '529961076625',
      google_maps_url: 'https://maps.google.com/?q=Artesanias+HANS+Becal+Campeche',
      imagen_url: 'https://lh3.googleusercontent.com/grass-cs/AABkmLf_e7GpB2jp8L5O6YhheUUeeIgcZD4b85iHhOAT6QfLcSxRbgkmPvsRjV7w2_l_apjfOXcjqBMy02upYc8JVuyPP9b7gNu5siExoMVlU5b4uknnD1DRyQAJLxrM6wQpA_U7_btd=w408-h306-k-no',
      horario: '8:00 AM - 9:00 PM',
      lat: 20.43420417859622,
      lng: -90.02795581803984
    },
    {
      id: 5,
      nombre_taller: 'Artesanias Britos',
      artesano_encargado: 'Familia Brito',
      precio_promedio: 100,
      telefono_whatsapp: '529991098534',
      google_maps_url: 'https://maps.app.goo.gl/TYCeuW5URi2H6Hj89',
      imagen_url: 'https://lh3.googleusercontent.com/grass-cs/AABkmLc3zlKd9u7jstDmheN-IKRT0PYdZM9-YXeUEjglHRF6lKlM5mntY9P7Th8XlSLFhuVM52_1HEd8oXHF9qLWJjp_rzV8nkZmUUqjF8mCwQCxgP7joTnrsRp_552YUDmKePm1j_VPv_OXfBLh=w408-h544-k-no',
      horario: '9:00 AM - 7:00 PM',
      lat: 20.442557676902858,
      lng: -90.03171913355042
    },
    {
      id: 6,
      nombre_taller: 'Artesanias De Chary',
      artesano_encargado: 'Dona Chary',
      precio_promedio: 100,
      telefono_whatsapp: '529961022368',
      google_maps_url: 'https://maps.app.goo.gl/GW1hvdFQuPLHdw1C6',
      imagen_url: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTrkvMLM9sQ-vKhtx3QtpkAG-LXIW3qVrFISUTaB-4UlhBOlg1pe8fMI7U&s=10',
      horario: '9:00 AM - 8:00 PM',
      lat: 20.441056557269327,
      lng: -90.0199181235049
    },
    {
      id: 7,
      nombre_taller: 'Artesanias Lool Jipi',
      artesano_encargado: 'Don Alfredo',
      precio_promedio: 120,
      telefono_whatsapp: '529961098799',
      google_maps_url: 'https://maps.app.goo.gl/oQi3WVR7CeG5QctB6',
      imagen_url: 'https://visitmexico.com/media/usercontent/68f92a916d33a-WhatsApp-Image-2025-10-22-at-12_gmxdot_50_gmxdot_15-PM_gmxdot_jpeg',
      horario: '8:00 AM - 8:00 PM',
      lat: 20.437231292560757,
      lng: -90.02712249826386
    }
  ];

  ngOnInit(): void {
    this.cargarResumenCalificaciones();
  }

  cargarResumenCalificaciones(): void {
    this.foroService.obtenerResumenCalificaciones().subscribe({
      next: (res) => {
        this.resumenCalificaciones = res || {};
        this.cdr.markForCheck();
        if (this.map) {
          this.renderMarkers();
        }
      },
      error: (err) => {
        console.error('Error cargando calificaciones del foro en mapa:', err);
      }
    });
  }

  getPromedio(cueva: CuevaTaller): number {
    return Number(this.resumenCalificaciones[cueva.id]?.promedio_calificacion ?? 0);
  }

  getTotalResenas(cueva: CuevaTaller): number {
    return Number(this.resumenCalificaciones[cueva.id]?.total_resenas ?? 0);
  }

  irAlForo(tallerId?: number): void {
    if (tallerId) {
      this.router.navigate(['/foro-talleres'], { queryParams: { tallerId } });
    } else {
      this.router.navigate(['/foro-talleres']);
    }
  }

  ngAfterViewInit(): void {
    this.initMap();
  }

  // Métodos de control del modal
  abrirReserva(cueva: CuevaTaller): void {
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
    this.markers.forEach((m) => m.remove());
    this.markers = [];
    this.marcadoresPorId.clear();

    const iconRetinaUrl = 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png';
    const iconUrl = 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png';
    const shadowUrl = 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png';

    const customIcon = L.icon({
      iconUrl,
      iconRetinaUrl,
      shadowUrl,
      iconSize: [25, 41],
      iconAnchor: [12, 41],
      popupAnchor: [1, -34],
      shadowSize: [41, 41]
    });

    this.cuevas.forEach((cueva) => {
      const total = this.getTotalResenas(cueva);
      const promedio = this.getPromedio(cueva).toFixed(1);
      const ratingHtml = total > 0
        ? `<span class="pill-rating">★ ${promedio} (${total})</span>`
        : `<span class="pill-rating sin-resenas">★ Nuevo</span>`;

      const popupDiv = document.createElement('div');
      popupDiv.className = 'popup-cueva';
      popupDiv.innerHTML = `
        ${cueva.imagen_url ? `<img src="${cueva.imagen_url}" alt="${cueva.nombre_taller}">` : ''}
        <div class="popup-cuerpo">
          <div class="popup-titulo">
            <h4>${cueva.nombre_taller}</h4>
            ${ratingHtml}
          </div>
          <p><strong>Encargado:</strong> ${cueva.artesano_encargado}</p>
          <p><strong>Horario:</strong> ${cueva.horario}</p>
          <p class="popup-precio">Desde $${cueva.precio_promedio} MXN</p>
          <div class="popup-acciones">
            <button id="btn-reserva-${cueva.id}" type="button" class="btn btn-verde btn-sm btn-bloque">📅 Reservar visita</button>
            <a href="https://wa.me/${cueva.telefono_whatsapp}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm btn-bloque">💬 WhatsApp</a>
          </div>
        </div>
      `;

      const marker = L.marker([cueva.lat, cueva.lng], { icon: customIcon })
        .addTo(this.map)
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
  }

  /** Clic en la lista: vuela al taller y despliega su tarjeta (popup) en el mapa. */
  seleccionarCueva(cueva: CuevaTaller): void {
    this.cuevaActivaId = cueva.id;
    if (!this.map) return;
    this.map.flyTo([cueva.lat, cueva.lng], 17, { duration: 1.2 });
    this.map.once('moveend', () => this.marcadoresPorId.get(cueva.id)?.openPopup());
    // En móvil la lista va arriba: baja hasta el mapa para ver la tarjeta.
    if (window.matchMedia('(max-width: 900px)').matches) {
      document.getElementById('mapa-cuevas')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  centrarEnCueva(lat: number, lng: number): void {
    if (this.map) {
      this.map.flyTo([lat, lng], 17, { duration: 1.5 });
    }
  }
}
