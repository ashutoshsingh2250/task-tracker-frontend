'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { adminGroups, availableAdminDestinations, type AdminDestinationKey } from '../app-navigation';
import { Feedback, PageHeader } from '../page-surface';
import { useAuthMe } from '../use-auth-me';
import { SetupChecklist } from './setup-checklist';

const descriptions: Record<AdminDestinationKey, 'descSettings' | 'descSitesGeofences' | 'descAttendancePolicy' | 'descPeople' | 'descLeaveAdmin' | 'descShifts' | 'descHolidays' | 'descTaskStatuses' | 'descOrganization' | 'descRoles' | 'descAudit'> = {
  settings: 'descSettings',
  sitesGeofences: 'descSitesGeofences',
  attendancePolicy: 'descAttendancePolicy',
  people: 'descPeople',
  leaveAdmin: 'descLeaveAdmin',
  shifts: 'descShifts',
  holidays: 'descHolidays',
  taskStatuses: 'descTaskStatuses',
  organization: 'descOrganization',
  roles: 'descRoles',
  audit: 'descAudit',
};

export function AdminScreen() {
  const t = useTranslations('Navigation');
  const profile = useAuthMe();
  const destinations = availableAdminDestinations(profile.data?.permissions, profile.data?.grants);
  const visible = adminGroups
    .map((group) => ({ ...group, destinations: destinations.filter((item) => group.keys.includes(item.key)) }))
    .filter((group) => group.destinations.length);
  return (
    <>
      <PageHeader title={t('admin')} />
      <SetupChecklist />
      {profile.isPending ? <Feedback className="mt-4">{t('loading')}</Feedback>
        : profile.isError ? <Feedback className="mt-4" tone="error">{t('profileError')}</Feedback>
        : visible.length ? (
          <div className="mt-6 grid gap-8 lg:grid-cols-2">
            {visible.map((group) => (
              <section key={group.title} aria-labelledby={group.title}>
                <h2 id={group.title} className="section-title">{t(group.title)}</h2>
                <ul className="mt-3 divide-y divide-rule border-y border-rule">
                  {group.destinations.map(({ key, href }) => (
                    <li key={key}>
                      <Link className="flex min-h-11 flex-col justify-center gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4" href={href}>
                        <span className="font-semibold underline underline-offset-4">{t(key)}</span>
                        <span className="text-sm text-ink-muted sm:max-w-[16rem] sm:text-end">{t(descriptions[key])}</span>
                      </Link>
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
