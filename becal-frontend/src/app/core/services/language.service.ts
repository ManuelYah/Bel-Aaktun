import { Injectable, signal } from '@angular/core';
import { CodigoIdioma, IDIOMAS, TEXTOS } from '../../shared/i18n/textos';

const CLAVE_IDIOMA = 'bel_idioma';

/**
 * Idioma de la interfaz pública (ES / EN; Maya en preparación).
 * Los textos viven en shared/i18n/textos.ts y se usan con el pipe `t`:
 *   {{ 'nav.inicio' | t }}
 * Si una clave no existe en el idioma elegido se muestra en español.
 */
@Injectable({
  providedIn: 'root',
})
export class LanguageService {
  readonly idiomas = IDIOMAS;
  readonly idioma = signal<CodigoIdioma>(this.idiomaGuardado());

  constructor() {
    this.aplicarAlDocumento(this.idioma());
  }

  cambiar(codigo: CodigoIdioma): void {
    if (!IDIOMAS.some((i) => i.codigo === codigo && i.disponible)) return;
    this.idioma.set(codigo);
    this.aplicarAlDocumento(codigo);
    try {
      localStorage.setItem(CLAVE_IDIOMA, codigo);
    } catch {
      /* navegación privada: no se recuerda, pero funciona */
    }
  }

  t(clave: string): string {
    return TEXTOS[this.idioma()]?.[clave] ?? TEXTOS.es[clave] ?? clave;
  }

  private idiomaGuardado(): CodigoIdioma {
    try {
      const guardado = localStorage.getItem(CLAVE_IDIOMA) as CodigoIdioma | null;
      if (guardado && IDIOMAS.some((i) => i.codigo === guardado && i.disponible)) return guardado;
    } catch {
      /* sin acceso a localStorage */
    }
    return 'es';
  }

  private aplicarAlDocumento(codigo: CodigoIdioma): void {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = codigo === 'may' ? 'yua' : codigo;
    }
  }
}
