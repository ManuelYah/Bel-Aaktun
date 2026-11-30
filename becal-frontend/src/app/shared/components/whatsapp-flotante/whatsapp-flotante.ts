import { Component } from '@angular/core';
import { TPipe } from '../../i18n/t.pipe';
import { CONTACTO_NEGOCIO } from '../../contacto-negocio';

/** Botón flotante de WhatsApp (abajo a la derecha) en las páginas públicas. */
@Component({
  selector: 'app-whatsapp-flotante',
  standalone: true,
  imports: [TPipe],
  template: `
    <a class="wa-flotante"
       [href]="enlace"
       target="_blank"
       rel="noopener"
       [attr.aria-label]="'comun.whatsappFlotante' | t">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path fill="currentColor" d="M16.04 3C9.4 3 4 8.4 4 15.04c0 2.13.56 4.2 1.62 6.03L4 29l8.13-1.59a12 12 0 0 0 3.9.65h.01C22.66 28.06 28 22.66 28 16.02 28 9.4 22.66 3 16.04 3zm0 22.9h-.01a9.9 9.9 0 0 1-5.05-1.38l-.36-.21-4.83.95.98-4.7-.24-.38a9.86 9.86 0 0 1-1.52-5.24c0-5.47 4.46-9.92 9.94-9.92 5.47 0 9.92 4.45 9.92 9.94 0 5.48-4.45 9.94-9.83 9.94zm5.44-7.42c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.63.71.23 1.36.2 1.87.12.57-.09 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.13-.27-.2-.57-.35z"/>
      </svg>
      <span class="wa-texto">{{ 'comun.whatsappFlotante' | t }}</span>
    </a>
  `,
  styles: [`
    .wa-flotante {
      position: fixed;
      right: max(1rem, env(safe-area-inset-right));
      bottom: max(1rem, env(safe-area-inset-bottom));
      z-index: 900;
      display: inline-flex;
      align-items: center;
      gap: 0.55rem;
      height: 56px;
      padding: 0 1.1rem 0 0.95rem;
      border-radius: 999px;
      background: linear-gradient(135deg, #3ee07f, #25d366 55%, #1da851);
      color: #fff;
      font-weight: 700;
      text-decoration: none;
      box-shadow: 0 14px 30px -10px rgba(37, 211, 102, 0.7);
      animation: pop 0.6s 1s var(--rebote) both;
      transition: transform 0.25s var(--rebote), box-shadow 0.25s ease;
    }

    .wa-flotante:hover {
      transform: translateY(-3px) scale(1.03);
      box-shadow: 0 18px 36px -10px rgba(37, 211, 102, 0.85);
    }

    .wa-flotante svg {
      width: 28px;
      height: 28px;
      flex-shrink: 0;
    }

    /* Pulso suave para llamar la atención sin molestar */
    .wa-flotante::before {
      content: "";
      position: absolute;
      inset: 0;
      border-radius: inherit;
      box-shadow: 0 0 0 0 rgba(37, 211, 102, 0.55);
      animation: wa-pulso 2.8s 2s ease-out infinite;
      pointer-events: none;
    }

    @keyframes wa-pulso {
      0% { box-shadow: 0 0 0 0 rgba(37, 211, 102, 0.55); }
      70%, 100% { box-shadow: 0 0 0 16px rgba(37, 211, 102, 0); }
    }

    @media (max-width: 640px) {
      .wa-flotante {
        width: 56px;
        padding: 0;
        justify-content: center;
      }

      .wa-texto {
        display: none;
      }
    }
  `]
})
export class WhatsappFlotante {
  readonly enlace = `https://wa.me/${CONTACTO_NEGOCIO.whatsapp}?text=${encodeURIComponent(
    'Hola, vi la página de Bel-Aaktun y me gustaría información para visitar las cuevas de Bécal.'
  )}`;
}
