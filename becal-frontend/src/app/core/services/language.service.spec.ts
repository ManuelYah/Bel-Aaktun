import { TestBed } from '@angular/core/testing';

import { LanguageService } from './language.service';

describe('LanguageService', () => {
  let service: LanguageService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(LanguageService);
  });

  it('empieza en español', () => {
    expect(service.idioma()).toBe('es');
    expect(service.t('nav.inicio')).toBe('Inicio');
  });

  it('traduce al inglés y recuerda la elección', () => {
    service.cambiar('en');
    expect(service.t('nav.inicio')).toBe('Home');
    expect(document.documentElement.lang).toBe('en');
    expect(localStorage.getItem('bel_idioma')).toBe('en');
  });

  it('no activa idiomas que aún no están disponibles', () => {
    service.cambiar('may');
    expect(service.idioma()).toBe('es');
  });

  it('si falta una clave devuelve la clave', () => {
    expect(service.t('no.existe')).toBe('no.existe');
  });
});
