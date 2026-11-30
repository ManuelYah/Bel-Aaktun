import { Component, Input, Output, EventEmitter, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Reserva } from '../../core/models/reserva.model';
import { ReservasService } from '../../core/services/reservas.service';
import { TPipe } from '../../shared/i18n/t.pipe';

/** Fecha local en formato YYYY-MM-DD (lo que espera <input type="date">). */
function fechaLocal(dias = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

@Component({
  selector: 'app-crear-reserva',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TPipe],
  templateUrl: './reserva.html',
  styleUrl: './reserva.css'
})
export class CrearReserva {
  private reservasService = inject(ReservasService);

  @Input() tallerId!: number;
  @Input() nombreTaller: string = '';
  @Output() cerrarModal = new EventEmitter<boolean>();

  /** Mismos límites que valida el backend. */
  readonly fechaMinima = fechaLocal(0);
  readonly fechaMaxima = fechaLocal(365);
  readonly maxPersonas = 15;

  nuevaReserva: Reserva = {
    taller_id: 0,
    nombre_visitante: '',
    email_visitante: '',
    telefono_visitante: '',
    numero_personas: 1,
    fecha_reserva: '',
    hora_reserva: '10:00'
  };
  /** Campo trampa anti-bots: las personas nunca lo llenan. */
  website = '';

  enviando = signal(false);
  error = signal('');
  folio = signal('');

  enviarReserva(): void {
    const r = this.nuevaReserva;
    if (!r.nombre_visitante || !r.email_visitante || !r.fecha_reserva || !r.telefono_visitante) {
      this.error.set('Completa todos los campos para reservar.');
      return;
    }
    if (r.fecha_reserva < this.fechaMinima) {
      this.error.set('La fecha ya pasó. Elige una fecha a partir de hoy.');
      return;
    }

    this.error.set('');
    this.enviando.set(true);
    r.taller_id = this.tallerId;

    this.reservasService.crear({ ...r, website: this.website }).subscribe({
      next: (response) => {
        this.enviando.set(false);
        this.folio.set(response.folio);
      },
      error: (err: HttpErrorResponse) => {
        this.enviando.set(false);
        this.error.set(
          err.error?.error ||
          (err.status === 0
            ? 'No pudimos conectar con el servidor. Intenta de nuevo en unos minutos.'
            : 'Ocurrió un error al enviar tu reserva. Por favor intenta de nuevo.')
        );
      }
    });
  }

  cancelar(): void {
    this.cerrarModal.emit(!!this.folio());
  }
}
