import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../i18n/t.pipe';
import { CONTACTO_NEGOCIO } from '../../contacto-negocio';

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [RouterLink, TPipe],
  templateUrl: './footer.html',
  styleUrl: './footer.css',
})
export class Footer {
  readonly contacto = CONTACTO_NEGOCIO;
  readonly anio = new Date().getFullYear();
}
