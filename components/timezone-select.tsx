'use client';

import { useSyncExternalStore } from 'react';

const defaultZone = 'Asia/Kolkata';
const zones = Intl.supportedValuesOf('timeZone').filter((zone) => zone !== 'Asia/Calcutta');
const subscribe = () => () => {};

interface TimezoneSelectProps {
  initial?: string | null;
  inheritLabel?: string;
  className?: string;
}

export function TimezoneSelect({ initial = defaultZone, inheritLabel, className }: TimezoneSelectProps) {
  // The browser and server can have different IANA releases. Hydrate with the saved choice first.
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const value = initial ?? (inheritLabel ? '' : defaultZone);
  const options = new Set([defaultZone, 'UTC', ...(ready ? zones : [])]);
  if (value) options.add(value);

  return (
    <select key={value} name="timezone" required={!inheritLabel} defaultValue={value} className={className ?? 'mt-2 form-control w-full font-normal'}>
      {inheritLabel && <option value="">{inheritLabel}</option>}
      {Array.from(options, (zone) => <option key={zone} value={zone}>{zone}</option>)}
    </select>
  );
}
