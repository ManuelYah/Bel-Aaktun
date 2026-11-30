import { Pipe, PipeTransform, inject } from '@angular/core';
import { LanguageService } from '../../core/services/language.service';

/**
 * Traduce una clave al idioma elegido:  {{ 'nav.inicio' | t }}
 * Es impuro para que, al cambiar de idioma, la vista se actualice sola
 * (lee la señal del idioma en cada detección de cambios).
 */
@Pipe({
  name: 't',
  standalone: true,
  pure: false
})
export class TPipe implements PipeTransform {
  private readonly idioma = inject(LanguageService);

  transform(clave: string): string {
    return this.idioma.t(clave);
  }
}
