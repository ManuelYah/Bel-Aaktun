import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { ApartadosService } from './apartados.service';

describe('ApartadosService', () => {
  let service: ApartadosService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
    service = TestBed.inject(ApartadosService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
