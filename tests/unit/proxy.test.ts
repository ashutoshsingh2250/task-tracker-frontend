import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { proxy } from '../../proxy';

describe('proxy session routing', () => {
  it('allows a stale-cookie session to reach tenant sign-in', () => {
    const request = new NextRequest('http://localhost/t/acme/login', {
      headers: { cookie: 'tt_session=stale-session' },
    });

    const response = proxy(request);

    expect(response.status).toBe(200);
    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it('serves the offline navigation fallback directly, but not to API fetches', () => {
    const documentRequest = new NextRequest('http://localhost/offline-today', { headers: { 'sec-fetch-dest': 'document' } });
    const apiRequest = new NextRequest('http://localhost/offline-today', { headers: { accept: 'application/json' } });
    expect(proxy(documentRequest).status).toBe(200);
    expect(proxy(apiRequest).status).toBe(200);
    expect(proxy(apiRequest).headers.get('x-middleware-next')).toBe('1');
  });

  it('redirects a cookie-less protected route to tenant sign-in', () => {
    const request = new NextRequest('http://localhost/t/acme/attendance');
    const response = proxy(request);
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('http://localhost/t/acme/login?returnTo=%2Ft%2Facme%2Fattendance');
  });
});
