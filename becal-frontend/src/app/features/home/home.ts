import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { RevealDirective } from '../../shared/directives/reveal.directive';
import { TPipe } from '../../shared/i18n/t.pipe';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterModule, RevealDirective, TPipe],
  templateUrl: './home.html',
  styleUrl: './home.css'
})
export class Home {
  /** Las cinco etapas del sombrero (los textos se traducen con home.pN / home.pNd). */
  readonly pasos = [
    { num: '01', icono: '🌿', maya: "Joch'ik le xa'an" },
    { num: '02', icono: '✂️', maya: "Xotik le xa'an" },
    { num: '03', icono: '☀️', maya: "Sákil'kunaj yéetel tikin" },
    { num: '04', icono: '⛰️', maya: "Tu'ut actun" },
    { num: '05', icono: '⭐', maya: 'Pixan u beel' },
  ];
}
