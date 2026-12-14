import { afterEach, describe, expect, it, vi } from 'vitest';
import { auditFiltersValid, getAuditExport, listAudit, requestAuditExport } from '../../features/audit/api/audit';

const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);

afterEach(() => fetchMock.mockReset());

describe('audit API', () => {
  it('validates inclusive date ranges', () => {
    expect(auditFiltersValid({ from: '2026-12-01', to: '2026-12-14' })).toBe(true);
    expect(auditFiltersValid({ from: '2026-12-14', to: '2026-12-01' })).toBe(false);
  });

  it('encodes exact filters and opaque cursors', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ items: [], nextCursor: 'next-page' }), { status: 200 }));
    await listAudit({ action: 'task.updated', entityType: 'Task', from: '2026-12-01' }, 'cursor/value');
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/audit-logs?action=task.updated&entityType=Task&from=2026-12-01&cursor=cursor%2Fvalue', expect.any(Object));
  });

  it('queues an export and reads its short-lived download URL', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: 'export-1', status: 'QUEUED' }), { status: 201 }));
    await expect(requestAuditExport({ actorType: 'SYSTEM' })).resolves.toMatchObject({ id: 'export-1', status: 'QUEUED' });
    expect(fetchMock).toHaveBeenLastCalledWith('/api/v1/audit-logs/exports', expect.objectContaining({ method: 'POST' }));

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: 'export-1', status: 'READY', url: 'https://files.example/audit.csv', error: null }), { status: 200 }));
    await expect(getAuditExport('export-1')).resolves.toMatchObject({ status: 'READY', url: 'https://files.example/audit.csv' });
  });
});
