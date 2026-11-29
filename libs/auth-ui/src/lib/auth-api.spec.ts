import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AUTH_API, AuthState } from './auth-api';
import { isLocalHost } from './sign-in-page';

describe('AuthState', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return {
      auth: TestBed.inject(AuthState),
      http: TestBed.inject(HttpTestingController),
    };
  }

  it('tells signed out (401) from a sign-in service that does not answer', async () => {
    const { auth, http } = setup();
    let loading = auth.load(true);
    http
      .expectOne(`${AUTH_API}/session`)
      .flush(
        { message: 'Sign in to continue.' },
        { status: 401, statusText: 'Unauthorized' },
      );
    expect(await loading).toBeNull();
    expect(auth.unreachable()).toBe(false);

    loading = auth.load(true);
    http
      .expectOne(`${AUTH_API}/session`)
      .flush('', { status: 504, statusText: 'Gateway Timeout' });
    expect(await loading).toBeNull();
    expect(auth.unreachable()).toBe(true);
  });
});

describe('isLocalHost', () => {
  it('knows your own machine', () => {
    expect(isLocalHost('localhost')).toBe(true);
    expect(isLocalHost('127.0.0.1')).toBe(true);
    expect(isLocalHost('island.example.com')).toBe(false);
  });
});
