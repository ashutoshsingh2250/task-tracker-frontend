import { Button } from '../button';
import { PreviewScreenHeader } from './preview-screen-header';

const auditRows = [
  ['12:18', 'Asha Rao', 'task.updated', 'OPS-277'],
  ['11:40', 'Dev Mehta', 'punch.created', 'Punch'],
  ['10:52', 'Asha Rao', 'leave.approved', 'Request'],
];

export function AuditScreen() {
  return (
    <section className="px-4 py-6 sm:px-7" aria-labelledby="audit-title">
      <PreviewScreenHeader title="Audit log" description="Recent actions, with sensitive details omitted" />
      <div className="mt-5 flex flex-wrap items-end gap-3"><label className="text-sm font-semibold">Action<select className="mt-2 block h-11 border border-rule bg-paper px-3 font-normal"><option>All actions</option><option>Task updated</option><option>Attendance reviewed</option></select></label><label className="text-sm font-semibold">Date<input aria-label="Audit date" type="date" className="mt-2 block h-11 border border-rule bg-paper px-3 font-normal" /></label><Button disabled>Export CSV</Button></div>
      <table className="mt-5 w-full border-collapse text-sm"><thead><tr className="border-y border-rule text-ink-muted"><th className="py-3 text-start font-medium">When</th><th className="py-3 text-start font-medium">Actor</th><th className="py-3 text-start font-medium">Action</th><th className="py-3 text-start font-medium">Entity</th></tr></thead>
        <tbody>{auditRows.map((row) => <tr key={row.join('-')} className="border-b border-rule">{row.map((value) => <td key={value} className="py-4">{value}</td>)}</tr>)}</tbody>
      </table>
      <p className="mt-4 text-xs text-ink-muted">Example records. Audit access is restricted to authorized tenant roles.</p>
    </section>
  );
}
