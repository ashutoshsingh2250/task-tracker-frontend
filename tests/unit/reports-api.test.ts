import { afterEach, describe, expect, it, vi } from 'vitest';
import { cancelSchedule, fetchExportStatus, fetchReport, reportParamsValid, requestExport } from '../../features/reports/api/reports';

const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);

afterEach(() => fetchMock.mockReset());

describe('reports API', () => {
  it('validates report windows and limits params by report type', () => {
    expect(reportParamsValid('attendance-register', {})).toBe(false);
    expect(reportParamsValid('late-early', { from: '2026-12-01', to: '2026-12-14' })).toBe(true);
    expect(reportParamsValid('late-early', { from: '2026-12-14', to: '2026-12-01' })).toBe(false);
    expect(reportParamsValid('overdue-tasks', { from: '2026-12-01' })).toBe(false);
    expect(reportParamsValid('leave-balances', { year: 2025 })).toBe(true);
    expect(reportParamsValid('leave-balances', { year: 1999 })).toBe(false);
  });

  it('loads a report with encoded params', async () => {
    const response = { type: 'overdue-tasks', title: 'Overdue Tasks', context: null, headers: ['Task'], rows: [['One']] };
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(response), { status: 200 }));
    await expect(fetchReport('overdue-tasks', {})).resolves.toEqual(response);
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/reports/types/overdue-tasks', expect.any(Object));
  });

  it('creates exports, reads opaque signed URLs, and cancels schedules', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: 'export-1', status: 'QUEUED' }), { status: 201 }));
    await requestExport('attendance-register', 'CSV', { from: '2026-12-01' });
    expect(fetchMock).toHaveBeenLastCalledWith('/api/v1/reports/exports', expect.objectContaining({ method: 'POST' }));

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: 'export-1', status: 'READY', url: 'https://files.example/export.csv', error: null }), { status: 200 }));
    await expect(fetchExportStatus('export-1')).resolves.toMatchObject({ status: 'READY', url: 'https://files.example/export.csv' });

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await cancelSchedule('schedule-1');
    expect(fetchMock).toHaveBeenLastCalledWith('/api/v1/reports/schedules/schedule-1', expect.objectContaining({ method: 'DELETE' }));
  });
});
