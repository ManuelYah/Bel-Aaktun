import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { Privacidad } from './privacidad';

describe('Privacidad', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Privacidad],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(Privacidad);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
