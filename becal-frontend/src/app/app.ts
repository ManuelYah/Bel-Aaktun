import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Navbar } from './shared/components/navbar/navbar';
import { Footer } from './shared/components/footer/footer';
import { WhatsappFlotante } from './shared/components/whatsapp-flotante/whatsapp-flotante';

/** Páginas de trabajo (panel de artesano y de admin): sin pie ni botón flotante. */
const RUTAS_DE_PANEL = ['/dashboard', '/admin'];
/** Páginas donde el botón de WhatsApp estorbaría. */
const RUTAS_SIN_WHATSAPP = [...RUTAS_DE_PANEL, '/login', '/recuperar', '/restablecer'];

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, Navbar, Footer, WhatsappFlotante],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class AppComponent {
  title = 'becal-frontend';

  private readonly router = inject(Router);
  private readonly ruta = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects.split(/[?#]/)[0])
    ),
    { initialValue: '/' }
  );

  esPanel(): boolean {
    return RUTAS_DE_PANEL.some((r) => this.ruta().startsWith(r));
  }

  conWhatsapp(): boolean {
    return !RUTAS_SIN_WHATSAPP.some((r) => this.ruta().startsWith(r));
  }
}
