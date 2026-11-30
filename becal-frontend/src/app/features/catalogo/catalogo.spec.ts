import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { catalogo } from './catalogo';

describe('catalogo', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [catalogo],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(catalogo);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
