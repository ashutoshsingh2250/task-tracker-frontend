import { useTranslations } from 'next-intl';
import { Button } from '../button';
import { PageHeader, TableFrame } from '../page-surface';

const balances = [
  { type: 'annual', available: 12, pending: 2 },
  { type: 'personal', available: 4, pending: 0 },
  { type: 'compensatory', available: 1, pending: 0 },
] as const;

export function LeaveScreen() {
  const t = useTranslations('LeavePreview');
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <TableFrame className="mt-5" label={t('title')}>
        <table className="w-full border-collapse text-secondary">
          <thead><tr className="border-b border-rule text-ink-muted">
            <th scope="col" className="px-3 py-3 text-start">{t('type')}</th>
            <th scope="col" className="px-3 py-3 text-end">{t('available')}</th>
            <th scope="col" className="px-3 py-3 text-end">{t('pending')}</th>
          </tr></thead>
          <tbody className="divide-y divide-rule">{balances.map(({ type, available, pending }) => (
            <tr key={type}>
              <th scope="row" className="px-3 py-3 text-start font-medium">{t(type)}</th>
              <td className="px-3 py-3 text-end">{t('days', { count: available })}</td>
              <td className="px-3 py-3 text-end">{pending ? t('days', { count: pending }) : '?'}</td>
            </tr>
          ))}</tbody>
        </table>
      </TableFrame>
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <DateField label={t('request')} /><DateField label={t('return')} /><Button variant="primary" disabled>{t('submit')}</Button>
      </div>
      <p className="mt-3 text-secondary text-ink-muted">{t('previewHint')}</p>
    </>
  );
}

function DateField({ label }: { label: string }) {
  return <label className="flex-1 text-secondary font-semibold">{label}<input type="date" className="form-control mt-2 block w-full font-normal" /></label>;
}
