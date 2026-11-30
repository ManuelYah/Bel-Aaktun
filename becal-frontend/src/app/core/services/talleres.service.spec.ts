import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { TalleresService } from './talleres.service';

describe('TalleresService', () => {
  let service: TalleresService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
    service = TestBed.inject(TalleresService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
