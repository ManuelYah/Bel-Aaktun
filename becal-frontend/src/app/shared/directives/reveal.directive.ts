import { Directive, ElementRef, Input, OnDestroy, OnInit, inject } from '@angular/core';

/**
 * Anima un elemento cuando entra en pantalla al hacer scroll.
 *
 *   <div appReveal>...</div>
 *   <div appReveal [revealDelay]="i * 80">...</div>
 *
 * Solo para contenido decorativo: mientras no aparece tiene opacity 0,
 * y las pruebas Selenium lo considerarían invisible.
 */
@Directive({
  selector: '[appReveal]',
  standalone: true
})
export class RevealDirective implements OnInit, OnDestroy {
  /** Retraso en milisegundos (útil para escalonar tarjetas). */
  @Input() revealDelay = 0;

  private readonly el = inject(ElementRef<HTMLElement>);
  private observer?: IntersectionObserver;

  ngOnInit(): void {
    const nodo: HTMLElement = this.el.nativeElement;

    if (typeof IntersectionObserver === 'undefined') {
      return; // Navegador sin soporte: se queda visible, sin animación.
    }

    nodo.classList.add('reveal');
    if (this.revealDelay) {
      nodo.style.setProperty('--reveal-delay', `${this.revealDelay}ms`);
    }

    this.observer = new IntersectionObserver(
      (entradas) => {
        for (const entrada of entradas) {
          if (entrada.isIntersecting) {
            nodo.classList.add('reveal-visible');
            this.observer?.disconnect();
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    this.observer.observe(nodo);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }
}
