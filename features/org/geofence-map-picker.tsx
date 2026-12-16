'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

type MapPickerProps = {
  latitude: number | '';
  longitude: number | '';
  radius: number | '';
  onChange: (value: { latitude: number; longitude: number }) => void;
};

const points = [
  { latitude: 18.5204, longitude: 73.8567 },
  { latitude: 19.076, longitude: 72.8777 },
  { latitude: 12.9716, longitude: 77.5946 },
  { latitude: 28.6139, longitude: 77.209 },
];

export function GeofenceMapPicker({ latitude, longitude, radius, onChange }: MapPickerProps) {
  const t = useTranslations('AdminConfig');
  const [mapAvailable, setMapAvailable] = useState(true);
  const currentLatitude = typeof latitude === 'number' ? latitude : 0;
  const currentLongitude = typeof longitude === 'number' ? longitude : 0;
  return (
    <section aria-labelledby="map-picker-title" className="mt-4 border border-rule bg-surface p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 id="map-picker-title" className="font-semibold">{t('mapTitle')}</h3><p className="mt-1 text-xs text-ink-muted">{t('mapHint')}</p></div>
        <button type="button" className="min-h-11 border border-rule px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-signal" onClick={() => setMapAvailable((value) => !value)}>{mapAvailable ? t('useCoordinates') : t('showMap')}</button>
      </div>
      {mapAvailable ? <div role="application" aria-label="Geofence map preview" className="relative mt-3 grid min-h-24 grid-cols-2 gap-px overflow-hidden border border-rule bg-rule sm:min-h-44 sm:grid-cols-4">
        {points.map((point) => <button key={`${point.latitude}-${point.longitude}`} type="button" aria-label={t('choosePoint', { latitude: point.latitude, longitude: point.longitude })} onClick={() => onChange({ latitude: point.latitude, longitude: point.longitude })} className={`min-h-14 bg-paper p-2 text-start text-xs hover:bg-surface focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-signal sm:min-h-20 ${Math.abs(currentLatitude - point.latitude) < 0.001 && Math.abs(currentLongitude - point.longitude) < 0.001 ? 'font-bold ring-2 ring-inset ring-signal' : ''}`}><span className="block text-signal">+</span>{point.latitude.toFixed(4)}, {point.longitude.toFixed(4)}</button>)}
        <p className="pointer-events-none absolute inset-x-2 bottom-2 bg-paper/90 px-2 py-1 text-xs text-ink-muted">{t('radiusPreview', { radius: radius || 0 })}</p>
      </div> : <p role="status" className="mt-3 border-s-2 border-signal bg-paper px-3 py-2 text-sm text-ink-muted">{t('mapOff')}</p>}
    </section>
  );
}
