'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { availableAdminDestinations } from '../app-navigation';
import { Feedback, PageHeader } from '../page-surface';
import { useAuthMe } from '../use-auth-me';
import { SetupChecklist } from './setup-checklist';

const groups = [
  { title: 'groupWorkspace', keys: ['settings'] },
  { title: 'groupOrganization', keys: ['organization', 'roles'] },
  { title: 'groupPeople', keys: ['people'] },
  { title: 'groupAttendance', keys: ['shifts', 'holidays'] },
  { title: 'groupTasks', keys: ['taskStatuses'] },
  { title: 'groupSecurity', keys: ['audit'] },
] as const;

const descriptions = {
  settings: 'descSettings',
  people: 'descPeople',
  shifts: 'descShifts',
  holidays: 'descHolidays',
  taskStatuses: 'descTaskStatuses',
  organization: 'descOrganization',
  roles: 'descRoles',
  audit: 'descAudit',
} as const;

export function AdminScreen() {
  const t = useTranslations('Navigation');
  const profile = useAuthMe();
  const destinations = availableAdminDestinations(profile.data?.permissions);
  const visible = groups
    .map((group) => ({ ...group, destinations: destinations.filter((item) => (group.keys as readonly string[]).includes(item.key)) }))
    .filter((group) => group.destinations.length);
  return (
    <>
      <PageHeader title={t('admin')} />
      <SetupChecklist />
      {profile.isPending ? <Feedback className="mt-4">{t('loading')}</Feedback>
        : profile.isError ? <Feedback className="mt-4" tone="error">{t('profileError')}</Feedback>
        : visible.length ? (
          <div className="mt-6 space-y-8">
            {visible.map((group) => (
              <section key={group.title} aria-labelledby={group.title}>
                <h2 id={group.title} className="section-title">{t(group.title)}</h2>
                <ul className="mt-3 divide-y divide-rule border-y border-rule">
                  {group.destinations.map(({ key, href }) => (
                    <li key={key} className="py-3">
                      <Link className="ledger-link" href={href}>{t(key)}</Link>
                      <p className="mt-1 text-sm text-ink-muted">{t(descriptions[key])}</p>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : <Feedback className="mt-4" tone="empty">{t('noAdmin')}</Feedback>}
    </>
  );
}
