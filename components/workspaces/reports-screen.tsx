import { Button } from '../button';
import { StatusMark } from '../status-priority';
import { PreviewScreenHeader } from './preview-screen-header';

const reports = [
  { name: 'Attendance register', period: 'Daily' },
  { name: 'Late and early summary', period: 'Weekly' },
  { name: 'Leave balances', period: 'Current year' },
  { name: 'Overdue tasks', period: 'Current week' },
  { name: 'Timesheet utilization', period: 'Current month' },
];

export function ReportsScreen() {
  return (
    <section className="px-4 py-6 sm:px-7" aria-labelledby="reports-title">
      <PreviewScreenHeader title="Standard reports" description="Choose a report and date range. Export files are generated securely." />
      <div className="mt-5 flex flex-wrap gap-3"><DateField label="From" /><DateField label="To" /></div>
      <table className="mt-5 w-full border-collapse text-sm"><thead><tr className="border-y border-rule text-ink-muted"><th className="py-3 text-start font-medium">Report</th><th className="py-3 text-start font-medium">Period</th><th className="py-3 text-start font-medium">Status</th><th className="py-3" /></tr></thead>
        <tbody>{reports.map((report) => <tr key={report.name} className="border-b border-rule"><th className="py-4 text-start font-medium">{report.name}</th><td className="py-4 text-ink-muted">{report.period}</td><td className="py-4"><StatusMark category="done">Ready</StatusMark></td><td className="py-4 text-end"><Button disabled>Export</Button></td></tr>)}</tbody>
      </table>
      <p className="mt-4 text-xs text-ink-muted">Report rows are examples. Signed exports require a workspace session.</p>
    </section>
  );
}

function DateField({ label }: { label: string }) {
  return <label className="text-sm font-semibold">{label}<input aria-label={`${label} date`} type="date" className="mt-2 block h-11 border border-rule bg-paper px-3 font-normal" /></label>;
}
