'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type MouseEvent, type ReactNode } from 'react';
import { loadOrgTree, orgKeys } from './api/org';
import type { OrgTreeDepartment, OrgTreeResponse } from '../../lib/api/generated/types.gen';

export function UnitDisclosure({ label, defaultOpen = true, selected = false, onSelect, children }: {
  label: ReactNode;
  defaultOpen?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  function toggle(event: MouseEvent<HTMLDetailsElement>) {
    const summary = event.currentTarget.firstElementChild;
    if (!(summary instanceof HTMLElement) || !summary.contains(event.target as Node)) return;
    event.preventDefault();
    event.stopPropagation();
    setOpen((value) => !value);
    onSelect?.();
  }
  return (
    <details open={open} onClick={toggle}>
      <summary aria-current={selected ? 'true' : undefined} className={`flex min-h-11 cursor-pointer list-none items-center gap-3 px-1 py-2 focus-visible:outline-2 focus-visible:outline-signal [&::-webkit-details-marker]:hidden ${selected ? 'bg-primary-subtle' : ''}`}>{label}</summary>
      {open ? <div className="ms-4 border-s border-rule">{children}</div> : null}
    </details>
  );
}

function Leaf({ name, meta }: { name: string; meta: string }) {
  return <li className="flex min-h-11 items-center gap-3 px-3"><span className="font-medium">{name}</span><span className="text-xs text-ink-muted">{meta}</span></li>;
}

function DepartmentBranch({ department }: { department: OrgTreeDepartment }) {
  const t = useTranslations('OrgAdmin.tree');
  const nested = department.departments.length + department.teams.length > 0;
  const label = <><span className="font-semibold">{department.name}</span><span className="text-xs text-ink-muted">{t('department')}</span></>;
  if (!nested) return <li className="flex min-h-11 items-center gap-3 px-1">{label}</li>;
  return (
    <li>
      <UnitDisclosure label={label}>
        <ul>
          {department.departments.map((child) => <DepartmentBranch key={child.id} department={child} />)}
          {department.teams.map((team) => <Leaf key={team.id} name={team.name} meta={t('team')} />)}
        </ul>
      </UnitDisclosure>
    </li>
  );
}

export function OrgTreeView({ data }: { data: OrgTreeResponse }) {
  const t = useTranslations('OrgAdmin.tree');
  const empty = data.legalEntities.length + data.sites.length + data.departments.length + data.teams.length === 0;
  return (
    <section aria-labelledby="org-tree-title">
      <h2 id="org-tree-title" className="font-display text-section font-semibold">{t('title')}</h2>
      {empty ? <p className="mt-4 border-y border-rule py-6 text-sm text-ink-muted">{t('empty')}</p> : (
        <ul className="mt-4 border-y border-rule">
          {data.legalEntities.map((entity) => (
            <li key={entity.id}>
              <UnitDisclosure label={<><span className="font-semibold">{entity.name}</span><span className="text-xs text-ink-muted">{t('legalEntity')}</span></>}>
                <ul>{entity.sites.map((site) => <Leaf key={site.id} name={site.name} meta={site.timezone} />)}</ul>
              </UnitDisclosure>
            </li>
          ))}
          {data.sites.map((site) => <Leaf key={site.id} name={site.name} meta={site.timezone} />)}
          {data.departments.map((department) => <DepartmentBranch key={department.id} department={department} />)}
          {data.teams.map((team) => <Leaf key={team.id} name={team.name} meta={t('team')} />)}
        </ul>
      )}
    </section>
  );
}

export function OrgTree() {
  const t = useTranslations('OrgAdmin');
  const { data, isLoading, isError } = useQuery({ queryKey: orgKeys.tree, queryFn: loadOrgTree });
  if (isLoading) return <p role="status" className="py-4 text-sm text-ink-muted">{t('tree.loading')}</p>;
  if (isError) return <p role="alert" className="py-4 text-sm text-flagged">{t('requestError')}</p>;
  return data ? <OrgTreeView data={data} /> : null;
}
