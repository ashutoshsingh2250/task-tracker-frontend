import { useFormatter, useTranslations } from 'next-intl';
import { Button } from '../button';
import { PageHeader, TableFrame } from '../page-surface';

const days = [8, 9, 10, 11, 12].map((day) => new Date(Date.UTC(2025, 11, day)));
const entries = [
  { task: 'inspection', hours: [1.5, 2, 1, 2, null] },
  { task: 'materials', hours: [null, 1, 1.5, 1, null] },
  { task: 'handover', hours: [0.5, null, 1, 0.5, null] },
] as const;

export function TimesheetsScreen() {
  const t = useTranslations('TimesheetsPreview');
  const format = useFormatter();
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} actions={<Button disabled>{t('submit')}</Button>} />
      <TableFrame className="mt-5" label={t('title')}>
        <table className="w-full min-w-[34rem] border-collapse text-secondary">
          <thead><tr className="border-b border-rule text-ink-muted">
            <th scope="col" className="px-3 py-3 text-start">{t('task')}</th>
            {days.map((day) => <th key={day.getUTCDate()} scope="col" className="px-3 py-3 text-end">{format.dateTime(day, { weekday: 'short', day: 'numeric', timeZone: 'UTC' })}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-rule">{entries.map(({ task, hours }) => (
            <tr key={task}>
              <th scope="row" className="px-3 py-3 text-start font-medium">{t(task)}</th>
              {hours.map((hour, index) => <td key={index} className="px-3 py-3 text-end">{hour === null ? '?' : format.number(hour)}</td>)}
            </tr>
          ))}</tbody>
          <tfoot><tr className="border-t border-rule">
            <th scope="row" className="px-3 py-3 text-start">{t('total')}</th>
            {days.map((day, index) => <td key={day.getUTCDate()} className="px-3 py-3 text-end font-semibold">{format.number(entries.reduce((sum, entry) => sum + (entry.hours[index] ?? 0), 0))}</td>)}
          </tr></tfoot>
        </table>
      </TableFrame>
      <p className="mt-4 text-secondary text-ink-muted">{t('warning')}</p>
    </>
  );
}
