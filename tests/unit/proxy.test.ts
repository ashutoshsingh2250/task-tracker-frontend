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

  it('redirects a cookie-less protected route to tenant sign-in', () => {
    const request = new NextRequest('http://localhost/t/acme/attendance');

    const response = proxy(request);

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('http://localhost/t/acme/login?returnTo=%2Ft%2Facme%2Fattendance');
  });
});
