'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { primaryDestinations, shellGroups } from '../app-navigation';
import { PageHeader } from '../page-surface';
import { useAuthMe } from '../use-auth-me';

export function MoreScreen() {
  const t = useTranslations('Navigation');
  const { data } = useAuthMe();
  const tabs = new Set<string>(primaryDestinations.map((item) => item.href));
  const groups = shellGroups(data?.permissions, data?.grants)
    .map((group) => ({ ...group, items: group.items.filter((item) => !tabs.has(item.href)) }))
    .filter((group) => group.items.length);

  return (
    <>
      <PageHeader title={t('more')} />
      <div className="admin-directory mt-6 grid gap-8">
        {groups.map((group) => (
          <section key={group.key} aria-labelledby={`more-${group.key}`}>
            <h2 id={`more-${group.key}`} className="text-meta font-semibold text-ink-muted">{t(group.key)}</h2>
            <ul className="grid sm:grid-cols-2">
              {group.items.map(({ key, href }) => <li key={key}><Link className="ledger-link" href={href}>{t(key)}</Link></li>)}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
