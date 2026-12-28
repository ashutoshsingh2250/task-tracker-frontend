'use client';

import { useFormMutation } from '../../lib/use-form-mutation';

import { ValidatedInput } from '../../components/validated-input';
import { TimezoneSelect } from '../../components/timezone-select';

import { Feedback, PageHeader } from '../../components/page-surface';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { AdminLocalNav } from '../../components/admin-local-nav';
import type { AttendancePolicyValues, GeofenceResponse, UpdateAttendancePolicyDto } from '../../lib/api/generated/types.gen';
import { ApiError } from '../../lib/api/http';
import { ActionIcon } from '../../components/action-icon';
import { Button } from '../../components/button';
import { ConfirmDialog, Dialog } from '../../components/overlay';
import { listSites, orgKeys } from './api/org';
import { GeofenceMapPicker } from './geofence-map-picker';
import { adminConfigKeys, createGeofence, deactivateGeofence, getSiteAttendancePolicy, getTenantAttendancePolicy, getTenantSettings, listGeofences, requestLogoUpload, updateGeofence, updateSiteAttendancePolicy, updateTenantAttendancePolicy, updateTenantSettings, uploadLogo } from './api/admin-config';

type PolicyForm = UpdateAttendancePolicyDto & { outsideFencePolicy: 'BLOCK' | 'FLAG' | 'ALLOW'; selfieRequired: boolean };
const policyFields: Array<{ key: keyof PolicyForm; min: number; max: number }> = [
  { key: 'accuracyThresholdM', min: 5, max: 1000 },
  { key: 'duplicatePunchWindowSeconds', min: 10, max: 600 },
  { key: 'clockSkewLimitMinutes', min: 1, max: 60 },
  { key: 'impossibleTravelKmh', min: 50, max: 1200 },
  { key: 'regularizationWindowDays', min: 1, max: 60 },
  { key: 'dayCloseBufferMinutes', min: 0, max: 720 },
];

function problemMessage(error: unknown, t: ReturnType<typeof useTranslations<'AdminConfig'>>) {
  if (error instanceof ApiError && error.status === 403) return t('permissionDenied');
  if (error instanceof ApiError && error.problem?.type?.includes('tenant-timezone-locked')) return t('timezoneLocked');
  if (error instanceof ApiError && error.status === 409) return t('conflict');
  return t('requestError');
}

function policyFrom(values: AttendancePolicyValues): PolicyForm {
  return { ...values };
}

const sectionKey = { settings: 'settings', sites: 'sitesGeofences', policy: 'attendancePolicy' } as const;

export function AdminConfigScreen() {
  const nav = useTranslations('Navigation');
  const t = useTranslations('AdminConfig');
  const queryClient = useQueryClient();
  const requested = useSearchParams().get('section');
  const [tab, setTab] = useState<'settings' | 'sites' | 'policy'>(requested === 'sites' || requested === 'policy' ? requested : 'settings');
  const [siteId, setSiteId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [geofenceForm, setGeofenceForm] = useState<GeofenceResponse | 'new' | null>(null);
  const [geofenceDraft, setGeofenceDraft] = useState({ latitude: '' as number | '', longitude: '' as number | '', radius: 500 as number | '' });
  const [policy, setPolicy] = useState<PolicyForm | null>(null);
  const [sitePolicy, setSitePolicy] = useState<PolicyForm | null>(null);
  const [confirmGeofence, setConfirmGeofence] = useState<GeofenceResponse | null>(null);
  const [logoError, setLogoError] = useState('');
  const [uploading, setUploading] = useState(false);
  const logoInput = useRef<HTMLInputElement>(null);
  const settingsQuery = useQuery({ queryKey: adminConfigKeys.settings, queryFn: getTenantSettings });
  const sitesQuery = useQuery({ queryKey: orgKeys.sites(), queryFn: () => listSites() });
  const tenantPolicyQuery = useQuery({ queryKey: adminConfigKeys.tenantPolicy, queryFn: getTenantAttendancePolicy, enabled: tab === 'policy' });
  const geofencesQuery = useQuery({ queryKey: adminConfigKeys.geofences(siteId), queryFn: () => listGeofences(siteId), enabled: Boolean(siteId) });
  const sitePolicyQuery = useQuery({ queryKey: adminConfigKeys.sitePolicy(siteId), queryFn: () => getSiteAttendancePolicy(siteId), enabled: Boolean(siteId) && tab === 'policy' });
  const settings = settingsQuery.data;
  const sites = sitesQuery.data?.items ?? [];
  const selectedSite = sites.find((site) => site.id === siteId);

  const saveSettings = useFormMutation({ mutationFn: (input: Parameters<typeof updateTenantSettings>[0]) => updateTenantSettings(input), onSuccess: async () => { setError(''); setNotice(t('saved')); await queryClient.invalidateQueries({ queryKey: adminConfigKeys.settings }); }, onError: (cause) => setError(problemMessage(cause, t)) });
  const savePolicy = useFormMutation({ mutationFn: (input: UpdateAttendancePolicyDto) => updateTenantAttendancePolicy(input), onSuccess: async () => { setError(''); setNotice(t('saved')); setPolicy(null); await queryClient.invalidateQueries({ queryKey: adminConfigKeys.tenantPolicy }); }, onError: (cause) => setError(problemMessage(cause, t)) });
  const saveSitePolicy = useFormMutation({ mutationFn: (input: UpdateAttendancePolicyDto) => updateSiteAttendancePolicy(siteId, input), onSuccess: async () => { setError(''); setNotice(t('saved')); setSitePolicy(null); await queryClient.invalidateQueries({ queryKey: adminConfigKeys.sitePolicy(siteId) }); }, onError: (cause) => setError(problemMessage(cause, t)) });
  const saveGeofence = useFormMutation({ mutationFn: (input: { name: string; lat: number; lng: number; radiusM: number }) => geofenceForm === 'new' ? createGeofence(siteId, { name: input.name, center: { lat: input.lat, lng: input.lng }, radiusM: input.radiusM }) : updateGeofence(siteId, geofenceForm!.id, { name: input.name, center: { lat: input.lat, lng: input.lng }, radiusM: input.radiusM }), onSuccess: async () => { setGeofenceForm(null); setNotice(t('saved')); await queryClient.invalidateQueries({ queryKey: adminConfigKeys.geofences(siteId) }); }, onError: (cause) => setError(problemMessage(cause, t)) });
  const removeGeofence = useFormMutation({ mutationFn: (id: string) => deactivateGeofence(siteId, id), onSuccess: async () => { setNotice(t('deactivated')); await queryClient.invalidateQueries({ queryKey: adminConfigKeys.geofences(siteId) }); }, onError: (cause) => setError(problemMessage(cause, t)) });

  async function submitSettings(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (uploading || saveSettings.isPending) return; const form = new FormData(event.currentTarget); saveSettings.mutate({ timezone: String(form.get('timezone')), locale: String(form.get('locale')) as 'en' | 'hi', session: { idleMinutes: Number(form.get('idleMinutes')), absoluteHours: Number(form.get('absoluteHours')), maxConcurrent: Number(form.get('maxConcurrent')) }, accent: String(form.get('accent')) }); }
  function submitPolicy(event: FormEvent<HTMLFormElement>, target: 'tenant' | 'site') { event.preventDefault(); const form = new FormData(event.currentTarget); const input: UpdateAttendancePolicyDto = { outsideFencePolicy: String(form.get('outsideFencePolicy')) as PolicyForm['outsideFencePolicy'], selfieRequired: form.get('selfieRequired') === 'on' }; for (const field of policyFields) input[field.key] = Number(form.get(String(field.key))) as never; (target === 'tenant' ? savePolicy : saveSitePolicy).mutate(input); }
  function submitGeofence(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = new FormData(event.currentTarget); const input = { name: String(form.get('name')).trim(), lat: Number(form.get('lat')), lng: Number(form.get('lng')), radiusM: Number(form.get('radiusM')) }; if (!input.name || input.lat < -90 || input.lat > 90 || input.lng < -180 || input.lng > 180 || input.radiusM < 20 || input.radiusM > 5000) { setError(t('geofenceValidation')); return; } saveGeofence.mutate(input); }
  async function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || uploading || saveSettings.isPending) return;
    setNotice('');
    setError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || !file.size || file.size > 2 * 1024 * 1024) {
      setLogoError(t('logoValidation'));
      return;
    }
    setLogoError('');
    setUploading(true);
    try {
      const details = await requestLogoUpload({ contentType: file.type as 'image/png' | 'image/jpeg' | 'image/webp', sizeBytes: file.size });
      await uploadLogo(details, file);
      saveSettings.mutate({ logoKey: details.key });
    } catch (cause) {
      setLogoError(problemMessage(cause, t));
    } finally {
      setUploading(false);
    }
  }
  function beginPolicy(kind: 'tenant' | 'site') { if (kind === 'tenant' && tenantPolicyQuery.data) setPolicy(policyFrom(tenantPolicyQuery.data.effective)); if (kind === 'site' && sitePolicyQuery.data) setSitePolicy(policyFrom(sitePolicyQuery.data.effective)); setError(''); }
  function openGeofence(form: GeofenceResponse | 'new') { setGeofenceForm(form); setGeofenceDraft(form === 'new' ? { latitude: '', longitude: '', radius: 500 } : { latitude: form.center.lat, longitude: form.center.lng, radius: form.radiusM }); }
  function changeGeofencePoint(value: { latitude: number; longitude: number }) { setGeofenceDraft((draft) => ({ ...draft, ...value })); }

  return <section aria-labelledby="admin-config-title">
    <PageHeader id="admin-config-title" title={t('title')} navigation={<>
      <AdminLocalNav current={sectionKey[tab]} showSections={false} />
      <nav aria-label={t('sections')} className="view-switch">
        {(['settings', 'sites', 'policy'] as const).map((item) => (
          <button key={item} type="button" aria-current={tab === item ? 'page' : undefined} onClick={() => {
            const url = new URL(window.location.href);
            url.searchParams.set('section', item);
            window.history.replaceState(null, '', url);
            setTab(item);
            setError('');
          }}>{t(item)}</button>
        ))}
      </nav>
    </>} />
    {error && <Feedback tone="error" className="mt-3">{error}</Feedback>}{notice && <p role="status" className="mt-3 text-sm text-ink-muted">{notice}</p>}
    {tab === 'settings' && settingsQuery.isPending && <Feedback className="mt-4">{t('loading')}</Feedback>}
    {tab === 'settings' && settingsQuery.isError && <Feedback tone="error" className="mt-4">{problemMessage(settingsQuery.error, t)}</Feedback>}
    {tab === 'settings' && settings && <form onSubmit={submitSettings} className="mt-6 grid gap-6 lg:grid-cols-[12rem_minmax(0,36rem)]">
      <nav aria-label={t('settingsSections')} className="flex flex-wrap content-start gap-2 lg:flex-col">{(['groupBranding', 'groupRegional', 'groupSession', 'passwordPolicy'] as const).map((item) => <button key={item} type="button" onClick={() => document.getElementById(`settings-${item}`)?.scrollIntoView({ block: 'start' })} className="min-h-11 max-w-full hover:bg-primary-subtle border-b-2 border-transparent px-1 text-start text-sm font-semibold text-ink-muted focus-visible:outline-2 focus-visible:outline-signal lg:border-b-0 lg:border-s-2 lg:px-3">{t(item)}</button>)}</nav>
      <div className="min-w-0 space-y-6">
        <fieldset id="settings-groupBranding" className="scroll-mt-4 space-y-4 min-w-0"><legend className="section-title">{t('groupBranding')}</legend><label className="block text-sm font-semibold">{t('accent')}<input name="accent" defaultValue={String((settings.branding as { accent?: string | null }).accent ?? '')} className="mt-2 form-control w-full font-normal" /></label><div><input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={uploading || saveSettings.isPending} onChange={upload} /><Button type="button" pending={uploading} disabled={saveSettings.isPending} aria-describedby={logoError ? 'logo-hint logo-error' : 'logo-hint'} onClick={() => logoInput.current?.click()}><ActionIcon name="upload" inline />{t('uploadLogo')}</Button><p id="logo-hint" className="mt-2 text-sm text-ink-muted">{t('logoHint')}</p>{logoError && <p id="logo-error" role="alert" className="field-error">{logoError}</p>}</div></fieldset>
        <fieldset id="settings-groupRegional" className="scroll-mt-4 space-y-4 min-w-0"><legend className="section-title">{t('groupRegional')}</legend><label className="block text-sm font-semibold">{t('timezone')}<TimezoneSelect initial={settings.timezone} /></label><label className="block text-sm font-semibold">{t('locale')}<select name="locale" defaultValue={settings.locale} className="mt-2 form-control w-full font-normal"><option value="en">{nav('english')}</option><option value="hi">{nav('hindi')}</option></select></label></fieldset>
        <fieldset id="settings-groupSession" className="scroll-mt-4 min-w-0"><legend className="section-title">{t('groupSession')}</legend><div className="field-grid grid gap-4 sm:grid-cols-3"><label className="text-sm font-semibold">{t('idle')}<ValidatedInput name="idleMinutes" type="number" required min="5" max="1440" defaultValue={settings.sessionPolicy.idleMinutes ?? 60} className="mt-2 form-control w-full font-normal" /></label><label className="text-sm font-semibold">{t('absolute')}<ValidatedInput name="absoluteHours" type="number" required min="1" max="720" defaultValue={settings.sessionPolicy.absoluteHours ?? 24} className="mt-2 form-control w-full font-normal" /></label><label className="text-sm font-semibold">{t('concurrent')}<ValidatedInput name="maxConcurrent" type="number" required min="1" max="50" defaultValue={settings.sessionPolicy.maxConcurrent ?? 5} className="mt-2 form-control w-full font-normal" /></label></div></fieldset>
        <section id="settings-passwordPolicy" className="scroll-mt-4 min-w-0" aria-labelledby="password-policy-title"><h2 id="password-policy-title" className="section-title">{t('passwordPolicy')}</h2><p className="mt-2 text-sm text-ink-muted">{t('passwordPolicyDetail')}</p></section>
        <div className="flex flex-wrap gap-3"><Button variant="primary" type="submit" disabled={uploading || saveSettings.isPending}>{t(saveSettings.isPending ? 'saving' : 'save')}</Button></div>
      </div>
    </form>}
    {tab !== 'settings' && <div className="mt-6 space-y-6"><label className="block max-w-xl text-sm font-semibold">{t('site')}<select value={siteId} onChange={(event) => { setSiteId(event.target.value); setPolicy(null); setSitePolicy(null); }} className="mt-2 form-control w-full font-normal"><option value="">{t('chooseSite')}</option>{sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></label>{selectedSite && <p className="text-sm font-semibold">{t('selectedSite', { name: selectedSite.name })}</p>}{tab === 'sites' && siteId && <section aria-labelledby="geofence-title"><div className="flex flex-wrap items-end justify-between gap-3 border-b border-rule pb-3"><div><h2 id="geofence-title" className="section-title">{t('geofences')}</h2><p className="mt-1 text-sm text-ink-muted">{t('mapFallback')}</p></div><Button variant="primary" onClick={() => openGeofence('new')}>{t('addGeofence')}</Button></div><ul className="divide-y divide-rule border-b border-rule">{(geofencesQuery.data?.items ?? []).map((fence) => <li key={fence.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-medium">{fence.name}</p><p className="text-xs text-ink-muted">{fence.center.lat}, {fence.center.lng}, {t('distanceMetres', { value: fence.radiusM })}{!fence.active && `, ${t('inactive')}`}</p></div><div className="flex gap-2"><Button onClick={() => openGeofence(fence)} disabled={!fence.active}>{t('edit')}</Button>{fence.active && <Button variant="danger" onClick={() => setConfirmGeofence(fence)}>{t('deactivate')}</Button>}</div></li>)}</ul></section>}{tab === 'policy' && <div className="grid gap-4 lg:grid-cols-2"><section className="border border-rule bg-surface p-4" aria-labelledby="tenant-policy-title"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id="tenant-policy-title" className="section-title">{t('tenantPolicy')}</h2><p className="mt-1 text-sm text-ink-muted">{t('tenantApplies')}</p></div><Button onClick={() => beginPolicy('tenant')}>{t('edit')}</Button></div>{tenantPolicyQuery.data && <p className="mt-3 text-sm">{t('effectiveValue')}: {tenantPolicyQuery.data.effective.outsideFencePolicy}</p>}</section><section className="border border-rule bg-surface p-4" aria-labelledby="site-policy-title"><h2 id="site-policy-title" className="section-title">{t('sitePolicy')}</h2>{!siteId && <p className="mt-2 text-sm text-ink-muted">{t('noSiteYet')}</p>}{siteId && sitePolicyQuery.data && <><p className="mt-2 text-sm text-ink-muted">{Object.keys(sitePolicyQuery.data.overrides).length ? t('overrideSet') : t('inherited')}</p><p className="mt-2 text-sm">{t('effectiveValue')}: {sitePolicyQuery.data.effective.outsideFencePolicy}</p><Button className="mt-3" onClick={() => beginPolicy('site')}>{t('edit')}</Button></>}</section></div>}</div>}
    {geofenceForm && <Dialog titleId="geofence-form-title" onClose={() => { if (!saveGeofence.isPending) setGeofenceForm(null); }} pending={saveGeofence.isPending}><form onSubmit={submitGeofence}><h2 id="geofence-form-title" className="section-title">{t('geofenceForm')}</h2><GeofenceMapPicker latitude={geofenceDraft.latitude} longitude={geofenceDraft.longitude} radius={geofenceDraft.radius} onChange={changeGeofencePoint} /><label className="mt-4 block text-sm font-semibold">{t('name')}<ValidatedInput name="name" required defaultValue={geofenceForm === 'new' ? '' : geofenceForm.name} className="mt-2 form-control w-full font-normal" /></label><div className="mt-4 grid gap-4 sm:grid-cols-3"><label className="text-sm font-semibold">{t('latitude')}<ValidatedInput name="lat" type="number" step="0.000001" min="-90" max="90" required value={geofenceDraft.latitude} onChange={(event) => setGeofenceDraft((draft) => ({ ...draft, latitude: event.target.value === '' ? '' : Number(event.target.value) }))} className="mt-2 form-control w-full font-normal" /></label><label className="text-sm font-semibold">{t('longitude')}<ValidatedInput name="lng" type="number" step="0.000001" min="-180" max="180" required value={geofenceDraft.longitude} onChange={(event) => setGeofenceDraft((draft) => ({ ...draft, longitude: event.target.value === '' ? '' : Number(event.target.value) }))} className="mt-2 form-control w-full font-normal" /></label><label className="text-sm font-semibold">{t('radius')}<ValidatedInput name="radiusM" type="number" min="20" max="5000" required value={geofenceDraft.radius} onChange={(event) => setGeofenceDraft((draft) => ({ ...draft, radius: event.target.value === '' ? '' : Number(event.target.value) }))} className="mt-2 form-control w-full font-normal" /></label></div><div className="sticky bottom-0 mt-6 flex justify-end gap-2 bg-surface py-3"><Button onClick={() => setGeofenceForm(null)}>{t('cancel')}</Button><Button variant="primary" type="submit" disabled={saveGeofence.isPending}>{t('save')}</Button></div></form></Dialog>}
    {(policy || sitePolicy) && <Dialog titleId="policy-form-title" onClose={() => { setPolicy(null); setSitePolicy(null); }}><form onSubmit={(event) => submitPolicy(event, policy ? 'tenant' : 'site')}><h2 id="policy-form-title" className="section-title">{t(policy ? 'tenantPolicy' : 'sitePolicy')}</h2>{sitePolicy && <p className="mt-2 text-sm text-ink-muted">{Object.keys(sitePolicyQuery.data?.overrides ?? {}).length ? t('overrideSet') : t('inherited')}</p>}<label className="mt-4 block text-sm font-semibold">{t('outsideFence')}<select name="outsideFencePolicy" defaultValue={(policy ?? sitePolicy)?.outsideFencePolicy} className="mt-2 form-control w-full font-normal"><option value="BLOCK">{t('modeBlock')}</option><option value="FLAG">{t('modeFlag')}</option><option value="ALLOW">{t('modeAllow')}</option></select></label>{policyFields.map((field) => <label key={field.key} className="mt-4 block text-sm font-semibold">{t(field.key)}<ValidatedInput name={field.key} type="number" required min={field.min} max={field.max} defaultValue={(policy ?? sitePolicy)?.[field.key] as number} className="mt-2 form-control w-full font-normal" /></label>)}<label className="mt-4 flex min-h-11 items-center gap-3 text-sm font-semibold"><input name="selfieRequired" type="checkbox" defaultChecked={(policy ?? sitePolicy)?.selfieRequired} />{t('selfieRequired')}</label><div className="sticky bottom-0 mt-6 flex justify-end gap-2 bg-surface py-3"><Button onClick={() => { setPolicy(null); setSitePolicy(null); }}>{t('cancel')}</Button><Button variant="primary" type="submit">{t('save')}</Button></div></form></Dialog>}
    {confirmGeofence && <ConfirmDialog titleId="geofence-deactivate-title" title={t('confirmDeactivateTitle', { name: confirmGeofence.name })} confirmLabel={t('deactivate')} cancelLabel={t('cancel')} destructive pending={removeGeofence.isPending} onClose={() => setConfirmGeofence(null)} onConfirm={() => removeGeofence.mutate(confirmGeofence.id, { onSuccess: () => setConfirmGeofence(null) })} />}
  </section>;
}
