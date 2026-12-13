import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest } from '../../lib/api/http';

afterEach(() => vi.unstubAllGlobals());

describe('apiRequest', () => {
  it('sends same-origin credentials without caching and serializes the request body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(apiRequest<{ ok: boolean }>('/api/v1/auth/session', { method: 'POST', body: { sample: true } })).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/session', expect.objectContaining({ credentials: 'include', cache: 'no-store', body: JSON.stringify({ sample: true }) }));
  });
  it('normalizes RFC 9457 errors while preserving status, details, and extensions', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ type: 'urn:task-tracker:problem:org-unit-in-use', title: 'Conflict', detail: 'Still in use', status: 409, blockers: [{ kind: 'sites', count: 2 }] }), { status: 409, headers: { 'Content-Type': 'application/problem+json' } })));
    await expect(apiRequest('/api/v1/legal-entities/ent-1')).rejects.toMatchObject<ApiError>({ name: 'ApiError', status: 409, message: 'Still in use', problem: { title: 'Conflict', blockers: [{ kind: 'sites', count: 2 }] } });
  });
  it('supports empty success responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(apiRequest<void>('/api/v1/auth/logout', { method: 'POST' })).resolves.toBeUndefined();
  });
  it('accepts an empty 202 response for password-reset requests', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 202 })));
    await expect(apiRequest<void>('/api/v1/auth/password-reset/request', { method: 'POST', body: { tenantSlug: 'acme', identifier: 'admin@acme.test' } })).resolves.toBeUndefined();
  });
});
