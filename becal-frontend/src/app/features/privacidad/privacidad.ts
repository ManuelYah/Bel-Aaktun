import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CONTACTO_NEGOCIO } from '../../shared/contacto-negocio';

/**
 * Aviso de privacidad (LFPDPPP, México).
 * Redactado a partir de los datos que el sitio realmente recoge; conviene que
 * lo revise un abogado antes de publicarlo como versión definitiva.
 */
@Component({
  selector: 'app-privacidad',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './privacidad.html',
  styleUrl: './privacidad.css'
})
export class Privacidad {
  readonly contacto = CONTACTO_NEGOCIO;
  readonly actualizado = '30 de noviembre de 2026';
}
