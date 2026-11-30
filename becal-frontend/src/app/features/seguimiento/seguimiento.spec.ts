import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { Seguimiento } from './seguimiento';

describe('Seguimiento', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Seguimiento],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(Seguimiento);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
