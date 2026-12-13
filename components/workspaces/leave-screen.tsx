import { Button } from '../button';
import { PreviewScreenHeader } from './preview-screen-header';

const balances = [
  { type: 'Annual leave', available: '12 days', pending: '2 days' },
  { type: 'Personal leave', available: '4 days', pending: '—' },
  { type: 'Compensatory time', available: '1 day', pending: '—' },
];

export function LeaveScreen() {
  return (
    <section className="px-4 py-6 sm:px-7" aria-labelledby="leave-title">
      <PreviewScreenHeader title="Leave balances" description="Current year, preview data" />
      <table className="mt-5 w-full border-collapse text-sm"><thead><tr className="border-y border-rule text-ink-muted"><th className="py-3 text-start font-medium">Type</th><th className="py-3 text-end font-medium">Available</th><th className="py-3 text-end font-medium">Pending</th></tr></thead>
        <tbody>{balances.map((balance) => <tr key={balance.type} className="border-b border-rule"><th className="py-4 text-start font-medium">{balance.type}</th><td className="py-4 text-end tabular-nums">{balance.available}</td><td className="py-4 text-end tabular-nums text-ink-muted">{balance.pending}</td></tr>)}</tbody>
      </table>
      <div className="mt-7 flex flex-wrap items-end gap-3 border-t border-rule pt-6"><DateField label="Request leave" /><DateField label="Return date" /><Button variant="primary" disabled>Submit request</Button></div>
      <p className="mt-3 text-xs text-ink-muted">Request submission is disabled until you sign in to your workspace.</p>
    </section>
  );
}

function DateField({ label }: { label: string }) {
  return <label className="flex-1 text-sm font-semibold">{label}<input type="date" className="mt-2 block h-11 w-full border border-rule bg-paper px-3 font-normal" /></label>;
}
