import { Button } from '../button';
import { PreviewScreenHeader } from './preview-screen-header';

const days = ['Mon 8', 'Tue 9', 'Wed 10', 'Thu 11', 'Fri 12'];
const entries = [
  ['Conveyor inspection notes', '1.5', '2', '1', '2', ''],
  ['Packing material count', '', '1', '1.5', '1', ''],
  ['Shift handover, line 3', '0.5', '', '1', '0.5', ''],
];
const totals = ['2', '3', '3.5', '3.5', '0'];

export function TimesheetsScreen() {
  return (
    <section className="px-4 py-6 sm:px-7" aria-labelledby="week-title">
      <div className="flex flex-wrap items-end justify-between gap-3"><PreviewScreenHeader title="Timesheet, 8–14 December" description="Draft week, all values shown in hours" /><Button disabled>Submit week</Button></div>
      <div className="mt-5 overflow-x-auto border-y border-rule"><table className="w-full min-w-[680px] text-sm"><thead><tr className="border-b border-rule text-ink-muted"><th className="py-3 text-start font-medium">Task</th>{days.map((day) => <th key={day} className="px-2 py-3 text-end font-medium">{day}</th>)}</tr></thead>
        <tbody>{entries.map(([task, ...hours]) => <tr key={task} className="border-b border-rule"><th className="py-4 text-start font-medium">{task}</th>{hours.map((hour, index) => <td key={`${task}-${index}`} className="px-2 py-4 text-end tabular-nums">{hour || '—'}</td>)}</tr>)}</tbody>
        <tfoot><tr><th className="py-3 text-start">Total</th>{totals.map((total, index) => <td key={index} className="px-2 py-3 text-end font-semibold tabular-nums">{total}</td>)}</tr></tfoot>
      </table></div>
      <p className="mt-4 text-sm text-late">Thursday has 3.5 logged hours so far. Compare against the recorded shift before submitting.</p>
    </section>
  );
}
