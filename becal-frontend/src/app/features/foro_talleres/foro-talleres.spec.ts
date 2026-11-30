import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { ForoTalleres } from './foro-talleres';

describe('ForoTalleres', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ForoTalleres],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(ForoTalleres);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
