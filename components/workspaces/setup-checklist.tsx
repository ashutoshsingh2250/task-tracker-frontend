'use client';

import Link from 'next/link';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { listShifts } from '../../features/attendance/team-api';
import { listGeofences } from '../../features/org/api/admin-config';
import { listSites, orgKeys } from '../../features/org/api/org';
import { listUsers, userKeys } from '../../features/users/api/users';
import { apiRequest } from '../../lib/api/http';
import type { ShiftAssignmentPage } from '../../lib/api/generated/types.gen';
import { Feedback } from '../page-surface';
import { useAuthMe } from '../use-auth-me';

export function SetupChecklist({ compact = false }: { compact?: boolean }) {
  const t = useTranslations('Setup');
  const profile = useAuthMe();
  const isTenantAdmin = profile.data?.grants.some((grant) => grant.systemKey === 'TENANT_ADMIN') === true;
  const sites = useQuery({ queryKey: orgKeys.sites(), queryFn: () => listSites(), enabled: isTenantAdmin });
  const shifts = useQuery({ queryKey: ['attendance', 'shifts', 'list'], queryFn: listShifts, enabled: isTenantAdmin });
  const activePeople = useQuery({ queryKey: userKeys.list({ status: 'ACTIVE' }), queryFn: () => listUsers({ status: 'ACTIVE' }), enabled: isTenantAdmin });
  const invitedPeople = useQuery({ queryKey: userKeys.list({ status: 'INVITED' }), queryFn: () => listUsers({ status: 'INVITED' }), enabled: isTenantAdmin });
  const today = sites.data?.items[0]?.timezone
    ? new Intl.DateTimeFormat('en-CA', { timeZone: sites.data.items[0].timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
    : new Date().toISOString().slice(0, 10);
  const assignments = useQuery({
    queryKey: ['attendance', 'shifts', 'assignments', 'setup', today],
    queryFn: () => apiRequest<ShiftAssignmentPage>(`/api/v1/shift-assignments?limit=100&activeOn=${today}`), enabled: isTenantAdmin,
  });
  const fences = useQueries({ queries: (sites.data?.items ?? []).map((site) => ({
    queryKey: ['admin', 'geofences', site.id], queryFn: () => listGeofences(site.id), enabled: isTenantAdmin,
  })) });

  if (!isTenantAdmin) return null;
  const pending = sites.isPending || shifts.isPending || activePeople.isPending || invitedPeople.isPending || assignments.isPending || fences.some((query) => query.isPending);
  const failed = sites.isError || shifts.isError || activePeople.isError || invitedPeople.isError || assignments.isError || fences.some((query) => query.isError);
  if (pending) return compact ? null : <section className="mt-5"><Feedback>{t('loading')}</Feedback></section>;
  if (failed) return compact ? null : <section className="mt-5"><Feedback tone="error">{t('loadError')}</Feedback></section>;

  const people = [...(activePeople.data?.items ?? []), ...(invitedPeople.data?.items ?? [])];
  const distinctPeople = new Set(people.map((person) => person.id));
  const hasSite = (sites.data?.items.length ?? 0) > 0;
  const hasFence = fences.some((query) => query.data?.items.some((fence) => fence.active));
  const hasShift = (shifts.data?.items.length ?? 0) > 0;
  const hasPeople = distinctPeople.size >= 10;
  const userId = profile.data?.userId;
  const assignedEmployee = people.some((person) => person.id !== userId
    && person.status === 'ACTIVE'
    && assignments.data?.items.some((assignment) => assignment.userId === person.id));
  const steps = [
    { key: 'site', href: '/admin/org', done: hasSite },
    { key: 'geofence', href: '/admin/settings', done: hasFence },
    { key: 'shift', href: '/admin/shifts', done: hasShift },
    { key: 'people', href: '/admin/users', done: hasPeople },
    { key: 'assignment', href: '/admin/shifts', done: assignedEmployee },
  ] as const;
  const complete = steps.every((step) => step.done);
  const nextStep = steps.find((step) => !step.done);

  if (compact) {
    if (complete || !nextStep) return null;
    return <section aria-label={t('title')} className="mt-6 border-y border-rule py-4">
      <p className="text-secondary text-ink-muted">{t('next', { step: t(nextStep.key) })}</p>
      <Link href={nextStep.href} className="shell-action mt-2 inline-flex min-h-11 items-center">{t('continueSetup')}</Link>
    </section>;
  }

  return <section aria-labelledby="setup-title" className="mt-6 border-y border-rule py-5">
    <h2 id="setup-title" className="font-display text-section font-bold">{complete ? t('completeTitle') : t('title')}</h2>
    <p className="mt-2 max-w-[70ch] text-secondary text-ink-muted">{complete ? t('completeDescription') : t('description')}</p>
    {!complete && <ol className="ruled-list mt-4">{steps.map((step) => <li key={step.key} className="flex min-h-14 items-center justify-between gap-3 py-2"><span className="min-w-0 break-words">{t(step.done ? 'done' : 'next', { step: t(step.key) })}</span><Link className="shell-action shrink-0" href={step.href}>{t(step.done ? 'review' : 'start')}</Link></li>)}</ol>}
    <p className="mt-3 text-meta text-ink-muted">{t('peopleProgress', { count: Math.min(distinctPeople.size, 10) })}</p>
    <Link href="/admin/settings" className="shell-action mt-3 inline-flex min-h-11 items-center">{t('reviewPolicies')}</Link>
    <Link href="/today" className="shell-action mt-2 inline-flex min-h-11 items-center">{t('firstPunch')}</Link>
  </section>;
}
