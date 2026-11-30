import { Component, HostListener, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './navbar.html',
  styleUrl: './navbar.css'
})
export class Navbar {
  currentLang: string = 'ES';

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

  setLanguage(lang: string) {
    this.currentLang = lang;
    // Aquí conectaremos luego el LanguageService para cambiar los textos globales
    console.log('Idioma seleccionado:', lang);
  }
}
