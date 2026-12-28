'use client';

import { TimezoneSelect } from '../../components/timezone-select';

import { ValidatedInput } from '../../components/validated-input';
import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '../../components/button';
import { Feedback, PageHeader } from '../../components/page-surface';
import type { OperatorTenant, ProvisionedTenant, ProvisionTenantDto } from '../../lib/api/generated/types.gen';

const fields = ['name', 'slug', 'timezone', 'adminName', 'adminEmail'] as const;

async function tenants(key: string, input?: ProvisionTenantDto) {
  if (window.location.origin !== 'http://127.0.0.1:3000') throw new Error();
  const response = await fetch('http://127.0.0.1:4010/api/v1/operator/tenants', {
    method: input ? 'POST' : 'GET', credentials: 'omit', cache: 'no-store', redirect: 'error',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: input ? JSON.stringify(input) : undefined,
  });
  if (!response.ok) throw new Error(String(response.status));
  return response;
}

export default function OperatorPage() {
  const t = useTranslations('Operator');
  const [key, setKey] = useState('');
  const [items, setItems] = useState<OperatorTenant[]>([]);
  const [created, setCreated] = useState<ProvisionedTenant>();
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    const form = event.currentTarget;
    const data = new FormData(form);
    const value = (name: string) => String(data.get(name) ?? '').trim();
    setError('');
    setCreated(undefined);
    setBusy(true);
    try {
      if (!key) {
        const credential = value('credential');
        const response = await tenants(credential);
        setItems(await response.json() as OperatorTenant[]);
        setKey(credential);
      } else {
        const response = await tenants(key, {
          name: value('name'), slug: value('slug'), timezone: value('timezone'), adminName: value('adminName'), adminEmail: value('adminEmail'),
        });
        const result = await response.json() as ProvisionedTenant;
        setItems([result, ...items]);
        setCreated(result);
        form.reset();
      }
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : '';
      setError(t(code === '409' ? 'duplicate' : code === '403' ? 'denied' : code === '400' ? 'invalid' : 'failed'));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return <main className="mx-auto max-w-4xl px-4 py-8 sm:px-8">
    <PageHeader title={t('title')} />
    {key && <Button className="mt-4" disabled={busy} onClick={() => {
      setKey(''); setItems([]); setCreated(undefined); setError('');
    }}>{t('lock')}</Button>}
    <form key={key ? 'create' : 'connect'} onSubmit={submit} autoComplete="off" className="grid gap-4 border-b border-rule py-6 sm:grid-cols-2">
      {key ? <>
        <h2 className="section-title sm:col-span-2">{t('create')}</h2>
        {fields.map((field) => <label key={field} className="min-w-0 font-semibold">{t(field)}
          {field === 'timezone' ? <TimezoneSelect /> : <ValidatedInput name={field} aria-describedby={field === 'slug' ? 'slug-hint' : undefined} type={field === 'adminEmail' ? 'email' : 'text'} required
            maxLength={field === 'slug' ? 63 : field === 'adminEmail' ? 254 : 200}
            pattern={field === 'slug' ? '[a-z0-9](?:[a-z0-9\\-]{0,61}[a-z0-9])?' : undefined}
            className="mt-2 block min-h-12 w-full border border-rule bg-surface px-3 font-normal" />}
          {field === 'slug' && <span id="slug-hint" className="text-meta font-normal text-ink-muted">{t('slugHint')}</span>}
        </label>)}
      </> : <label className="min-w-0 font-semibold sm:col-span-2">{t('key')}
        <ValidatedInput name="credential" pattern=".*\S.*" type="password" autoComplete="off" required className="mt-2 block min-h-12 w-full border border-rule bg-surface px-3" />
      </label>}
      <div className="sm:col-span-2"><Button type="submit" variant="primary" pending={busy}>{t(key ? 'submit' : 'connect')}</Button></div>
    </form>
    {error && <Feedback tone="error">{error}</Feedback>}
    {created && <Feedback tone={created.invitationQueued ? undefined : 'error'}>{t(created.invitationQueued ? 'queued' : 'unqueued', { slug: created.slug })}</Feedback>}
    {key && <section className="mt-6"><h2 className="section-title">{t('directory', { count: items.length })}</h2>
      <ul className="ruled-list">{items.map((item) => <li key={item.slug} className="flex flex-wrap justify-between gap-2 py-4 [overflow-wrap:anywhere]">
        <strong>{item.name}</strong><span>/t/{item.slug}/login</span><span className="text-ink-muted">{item.timezone}</span>
      </li>)}</ul>
    </section>}
  </main>;
}
