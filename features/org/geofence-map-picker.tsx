'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { mountMap } from './geofence-map';

type MapPickerProps = {
  latitude: number | '';
  longitude: number | '';
  radius: number | '';
  onChange: (value: { latitude: number; longitude: number }) => void;
};

const control = 'min-h-11 border border-rule px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-signal';

export function GeofenceMapPicker({ latitude, longitude, radius, onChange }: MapPickerProps) {
  const t = useTranslations('AdminConfig');
  const [show, setShow] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [location, setLocation] = useState<'idle' | 'pending' | 'failed'>('idle');
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<ReturnType<typeof mountMap> | null>(null);
  const request = useRef(0);
  const pin = t('pin');
  const zoomIn = t('zoomIn');
  const zoomOut = t('zoomOut');

  function choose(lat: number, lng: number) {
    request.current++;
    setLocation('idle');
    onChange({ latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) });
  }

  const select = useEffectEvent((lat: number, lng: number) => choose(lat, lng));
  const sync = useEffectEvent(() => {
    const point = latitude !== '' && longitude !== '' && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
      ? { lat: latitude, lng: longitude } : null;
    view.current?.update(point, radius !== '' && radius >= 20 && radius <= 5000 ? radius : 0);
  });

  useEffect(() => {
    if (!show) return;
    let closed = false;
    void import('./geofence-map').then(({ mountMap }) => {
      if (closed || !host.current) return;
      view.current = mountMap(host.current, { pin, zoomIn, zoomOut }, point => select(point.lat, point.lng), setUnavailable);
      sync();
    }).catch(() => { if (!closed) setUnavailable(true); });
    return () => {
      closed = true;
      view.current?.destroy();
      view.current = null;
    };
  }, [show, pin, zoomIn, zoomOut]);

  useEffect(() => { sync(); }, [latitude, longitude, radius]);
  // A late GPS result must never replace a manually edited point.
  useEffect(() => { request.current++; }, [latitude, longitude]);

  function locate() {
    if (!navigator.geolocation) return setLocation('failed');
    const id = ++request.current;
    setLocation('pending');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (id === request.current) choose(coords.latitude, coords.longitude);
      else setLocation('idle');
    }, () => { setLocation(id === request.current ? 'failed' : 'idle'); }, { enableHighAccuracy: true, timeout: 12000 });
  }

  return (
    <section aria-labelledby="map-picker-title" className="mt-4 border border-rule bg-surface p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="map-picker-title" className="font-semibold">{t('mapTitle')}</h3>
        <button type="button" className={control} onClick={() => setShow(!show)}>{t(show ? 'useCoordinates' : 'showMap')}</button>
      </div>
      {show ? <>
        <p className="mt-2 text-sm text-ink-muted">{t('mapHint')}</p>
        <div ref={host} role="region" aria-label={t('mapPreviewLabel')} className="geofence-map relative isolate z-0 mt-3 h-64 w-full border border-rule sm:h-80" />
        {unavailable && <p role="status" className="mt-2 text-sm">{t('mapUnavailable')}</p>}
      </> : <p role="status" className="mt-3 text-sm">{t('mapOff')}</p>}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <button type="button" className={control} onClick={locate} disabled={location === 'pending'}>{t(location === 'pending' ? 'locating' : 'useLocation')}</button>
        <span>{t('radiusPreview', { radius: radius || 0 })}</span>
      </div>
      {location === 'failed' && <p role="alert" className="mt-2 text-sm">{t('locationFailed')}</p>}
    </section>
  );
}
