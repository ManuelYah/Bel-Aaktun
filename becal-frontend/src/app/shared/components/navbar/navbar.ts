import { Component, HostListener, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { LanguageService } from '../../../core/services/language.service';
import { CodigoIdioma } from '../../i18n/textos';
import { TPipe } from '../../i18n/t.pipe';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterModule, TPipe],
  templateUrl: './navbar.html',
  styleUrl: './navbar.css'
})
export class Navbar {
  readonly idioma = inject(LanguageService);

  /** Menú desplegable en tablet/móvil. */
  menuAbierto = signal(false);
  /** La barra se vuelve translúcida y con sombra al bajar. */
  conScroll = signal(false);

  @HostListener('window:scroll')
  alHacerScroll(): void {
    this.conScroll.set(window.scrollY > 12);
  }

  @HostListener('window:keydown.escape')
  cerrarConEscape(): void {
    this.cerrarMenu();
  }

  alternarMenu(): void {
    this.menuAbierto.update((abierto) => !abierto);
  }

  cerrarMenu(): void {
    this.menuAbierto.set(false);
  }

  cambiarIdioma(evento: Event): void {
    this.idioma.cambiar((evento.target as HTMLSelectElement).value as CodigoIdioma);
  }
}
