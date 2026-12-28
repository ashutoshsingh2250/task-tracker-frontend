import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import { GeofenceMapPicker } from '../../features/org/geofence-map-picker';

const onChange = vi.fn();
afterEach(() => { cleanup(); onChange.mockReset(); vi.unstubAllGlobals(); });
function renderPicker(props: { latitude: number | ''; longitude: number | ''; radius: number | '' }) {
  return render(<NextIntlClientProvider locale="en" messages={en}><GeofenceMapPicker {...props} onChange={onChange} /></NextIntlClientProvider>);
}

describe('GeofenceMapPicker', () => {
  it('requests GPS only on demand and rounds to the coordinate field precision', async () => {
    const getCurrentPosition = vi.fn(success => success({ coords: { latitude: 12.34567891, longitude: -23.4567891 } }));
    vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition } });
    renderPicker({ latitude: '', longitude: '', radius: 100 });
    expect(getCurrentPosition).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Use my current location' }));
    expect(onChange).toHaveBeenCalledWith({ latitude: 12.345679, longitude: -23.456789 });
  });

  it('keeps the saved point when location permission is denied', async () => {
    vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition: (_success: unknown, fail: () => void) => fail() } });
    renderPicker({ latitude: 0, longitude: 0, radius: 500 });
    await userEvent.click(screen.getByRole('button', { name: 'Use my current location' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Location unavailable');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('shows the coordinate fallback without a map preview', async () => {
    const user = userEvent.setup();
    renderPicker({ latitude: 18.52, longitude: 73.85, radius: 250 });
    await user.click(screen.getByRole('button', { name: 'Use coordinate fields' }));
    expect(screen.getByRole('status')).toHaveTextContent('Map preview is off');
  });
});
