import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { AdminArtesano } from './admin-artesano';

describe('AdminArtesano', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminArtesano],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(AdminArtesano);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
