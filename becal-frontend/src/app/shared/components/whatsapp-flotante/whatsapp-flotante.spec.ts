import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { WhatsappFlotante } from './whatsapp-flotante';

describe('WhatsappFlotante', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WhatsappFlotante],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(WhatsappFlotante);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
