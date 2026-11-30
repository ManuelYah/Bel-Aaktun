import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { Cuevasmapa } from './cuevas-mapa';

describe('Cuevasmapa', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Cuevasmapa],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(Cuevasmapa);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
