import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { CrearReserva } from './reserva';

describe('CrearReserva', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CrearReserva],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(CrearReserva);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
