import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';

/**
 * "Olvidé mi contraseña".
 *  - /recuperar               -> pide el correo y envía el enlace
 *  - /restablecer?token=...   -> crea la contraseña nueva
 */
@Component({
  selector: 'app-recuperar',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './recuperar.html',
  styleUrl: '../login/login.css'
})
export class Recuperar implements OnInit {
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  modo: 'solicitar' | 'restablecer' = 'solicitar';
  token = '';

  email = '';
  password = '';
  confirmacion = '';

  enviando = signal(false);
  exito = signal('');
  error = signal('');

  ngOnInit(): void {
    this.modo = this.route.snapshot.data['modo'] === 'restablecer' ? 'restablecer' : 'solicitar';
    this.token = this.route.snapshot.queryParamMap.get('token') || '';
    if (this.modo === 'restablecer' && !this.token) {
      this.error.set('El enlace no es válido. Solicita uno nuevo.');
    }
  }

  solicitar(): void {
    this.error.set('');
    if (!this.email.trim()) {
      this.error.set('Escribe el correo de tu cuenta.');
      return;
    }
    this.enviando.set(true);
    this.auth.solicitarRecuperacion(this.email.trim()).subscribe({
      next: (res) => {
        this.enviando.set(false);
        this.exito.set(res.message);
      },
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        this.error.set(e.error?.error || 'No pudimos procesar la solicitud. Intenta de nuevo.');
      }
    });
  }

  restablecer(): void {
    this.error.set('');
    if (this.password !== this.confirmacion) {
      this.error.set('Las contraseñas no coinciden.');
      return;
    }
    this.enviando.set(true);
    this.auth.restablecerPassword(this.token, this.password).subscribe({
      next: (res) => {
        this.enviando.set(false);
        this.exito.set(res.message);
        setTimeout(() => this.router.navigate(['/login']), 2500);
      },
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        this.error.set(e.error?.error || 'No pudimos cambiar la contraseña. Intenta de nuevo.');
      }
    });
  }
}
