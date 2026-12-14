import { useRouter } from 'next/navigation';

const sections = [
  ['General', 'Workspace name, timezone, and locale', '/admin/settings'],
  ['Sites and geofences', 'Worksites, map picker, attendance boundaries', '/admin/settings'],
  ['People', 'Invitations, employee profiles, and imports', '/admin/users'],
  ['Organization', 'Legal entities, sites, departments, teams, and hierarchy', '/admin/org'],
  ['Roles and permissions', 'System roles and scoped assignments', '/admin/roles'],
  ['Attendance policy', 'Punch rules, shift defaults, regularization window', '/admin/settings'],
  ['Audit log', 'Tenant activity and compliance exports', '/admin/audit'],
] as const;

export function AdminScreen() {
  const router = useRouter();
  return (
    <section className="px-4 py-6 sm:px-7" aria-labelledby="admin-title">
      <header><h2 id="admin-title" className="font-display text-section font-semibold">Workspace settings</h2><p className="mt-1 text-sm text-ink-muted">Tenant preferences, organization, people, and access</p></header>
      <div className="mt-5 divide-y divide-rule border-y border-rule">{sections.map(([title, description, path]) => <button key={title} type="button" onClick={() => path && router.push(path)} disabled={!path} className="flex min-h-16 w-full items-center justify-between gap-4 py-3 text-start hover:bg-surface disabled:cursor-default disabled:opacity-60"><span><span className="block font-semibold">{title}</span><span className="mt-1 block text-sm text-ink-muted">{description}</span></span><span aria-hidden="true" className="text-xl">{path ? '›' : ''}</span></button>)}</div>
      <p className="mt-4 text-xs text-ink-muted">Administrator forms use the server’s current permissions and validation rules.</p>
    </section>
  );
}
