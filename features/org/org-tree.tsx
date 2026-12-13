'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { loadOrgTree, orgKeys } from './api/org';
import type { OrgTreeDepartment, OrgTreeResponse } from '../../lib/api/generated/types.gen';

type TreeProps = { data: OrgTreeResponse };

function renderDepartmentNode(department: OrgTreeDepartment, expanded: Record<string, boolean>, toggle: (id: string) => void, t: ReturnType<typeof useTranslations<'OrgAdmin.tree'>>): React.ReactNode {
  const open = expanded[`department-${department.id}`] ?? true;
  return <li key={department.id} className="border-s border-rule ps-4"><button type="button" aria-expanded={open} onClick={() => toggle(`department-${department.id}`)} className="flex min-h-11 w-full items-center gap-3 border-b border-rule py-2 text-start focus-visible:outline-2 focus-visible:outline-signal"><span aria-hidden="true" className="w-4">{open ? '−' : '+'}</span><span className="font-semibold">{department.name}</span><span className="text-xs text-ink-muted">{t('department')}</span></button>{open && <ul className="ms-3 divide-y divide-rule">{department.departments.map((child) => renderDepartmentNode(child, expanded, toggle, t))}{department.teams.map((team) => <li key={team.id} className="min-h-11 border-s border-rule py-3 ps-7"><span className="font-medium">{team.name}</span><span className="ms-3 text-xs text-ink-muted">{t('team')}</span></li>)}</ul>}</li>;
}

export function OrgTreeView({ data }: TreeProps) {
  const t = useTranslations('OrgAdmin.tree');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const toggle = (id: string) => setExpanded((current) => ({ ...current, [id]: !(current[id] ?? true) }));
  const renderSites = (sites: OrgTreeResponse['legalEntities'][number]['sites']) => sites.map((site) => { const open = expanded[`site-${site.id}`] ?? false; return <li key={site.id} className="border-s border-rule ps-4"><button type="button" aria-expanded={open} onClick={() => toggle(`site-${site.id}`)} className="flex min-h-11 w-full items-center gap-3 border-b border-rule py-2 text-start focus-visible:outline-2 focus-visible:outline-signal"><span aria-hidden="true" className="w-4">{open ? '−' : '+'}</span><span className="font-semibold">{site.name}</span><span className="text-xs text-ink-muted">{site.timezone}</span></button>{open && <p className="border-s border-rule py-2 ps-8 text-sm text-ink-muted">{t('site')}</p>}</li>; });
  const renderDepartment = (department: OrgTreeDepartment) => renderDepartmentNode(department, expanded, toggle, t);

  return (
    <section aria-labelledby="org-tree-title">
      <h2 id="org-tree-title" className="font-display text-section font-semibold">{t('title')}</h2>
      {data.legalEntities.length + data.sites.length + data.departments.length + data.teams.length === 0 ? <p className="mt-4 border-y border-rule py-6 text-sm text-ink-muted">{t('empty')}</p> : <ul className="mt-4 divide-y divide-rule border-y border-rule">{data.legalEntities.map((entity) => { const open = expanded[`entity-${entity.id}`] ?? true; return <li key={entity.id}><button type="button" aria-expanded={open} onClick={() => toggle(`entity-${entity.id}`)} className="flex min-h-12 w-full items-center gap-3 py-2 text-start focus-visible:outline-2 focus-visible:outline-signal"><span aria-hidden="true" className="w-4">{open ? '−' : '+'}</span><span className="font-semibold">{entity.name}</span><span className="text-xs text-ink-muted">{t('legalEntity')}</span></button>{open && <ul className="ms-5 divide-y divide-rule">{renderSites(entity.sites)}</ul>}</li>; })}{renderSites(data.sites)}{data.departments.map(renderDepartment)}{data.teams.map((team) => <li key={team.id} className="min-h-11 border-s border-rule py-3 ps-7"><span className="font-medium">{team.name}</span><span className="ms-3 text-xs text-ink-muted">{t('team')}</span></li>)}</ul>}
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
