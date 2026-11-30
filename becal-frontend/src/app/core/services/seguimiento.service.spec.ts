import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { SeguimientoService } from './seguimiento.service';

describe('SeguimientoService', () => {
  let service: SeguimientoService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
    service = TestBed.inject(SeguimientoService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
