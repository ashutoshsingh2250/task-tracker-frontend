import { PreviewScreenHeader } from './preview-screen-header';
import { useRouter } from 'next/navigation';

const sections = [
  ['General', 'Workspace name, timezone, and locale'],
  ['Sites and geofences', 'Worksites, map picker, attendance boundaries'],
  ['People', 'Invitations, employee profiles, and imports'],
  ['Organization', 'Legal entities, sites, departments, teams, and hierarchy'],
  ['Roles and permissions', 'System roles and scoped assignments'],
  ['Attendance policy', 'Punch rules, shift defaults, regularization window'],
  ['Audit log', 'Tenant activity and compliance exports'],
];

export function AdminScreen() {
  const router = useRouter();
  return (
    <section className="px-4 py-6 sm:px-7" aria-labelledby="admin-title">
      <PreviewScreenHeader title="Workspace settings" description="Tenant preferences, organization, people, and access" />
      <div className="mt-5 divide-y divide-rule border-y border-rule">{sections.map(([title, description]) => <button key={title} type="button" onClick={() => title === 'Organization' ? router.push('/admin/org') : undefined} className="flex min-h-16 w-full items-center justify-between gap-4 py-3 text-start hover:bg-surface"><span><span className="block font-semibold">{title}</span><span className="mt-1 block text-sm text-ink-muted">{description}</span></span><span aria-hidden="true" className="text-xl">›</span></button>)}</div>
      <p className="mt-4 text-xs text-ink-muted">Administrator forms are unavailable in preview mode.</p>
    </section>
  );
}
