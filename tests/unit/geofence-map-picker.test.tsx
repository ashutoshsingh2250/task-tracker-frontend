import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import { GeofenceMapPicker } from '../../features/org/geofence-map-picker';

const onChange = vi.fn();
afterEach(() => { cleanup(); onChange.mockReset(); });
function renderPicker(props: { latitude: number | ''; longitude: number | ''; radius: number | '' }) {
  return render(<NextIntlClientProvider locale="en" messages={en}><GeofenceMapPicker {...props} onChange={onChange} /></NextIntlClientProvider>);
}

describe('GeofenceMapPicker', () => {
  it('selects a point from the keyboard-accessible map preview', async () => {
    const user = userEvent.setup();
    renderPicker({ latitude: '', longitude: '', radius: 100 });
    await user.click(screen.getByRole('button', { name: 'Choose 18.5204, 73.8567' }));
    expect(onChange).toHaveBeenCalledWith({ latitude: 18.5204, longitude: 73.8567 });
  });

  it('shows the coordinate fallback without a map preview', async () => {
    const user = userEvent.setup();
    renderPicker({ latitude: 18.52, longitude: 73.85, radius: 250 });
    await user.click(screen.getByRole('button', { name: 'Use coordinate fields' }));
    expect(screen.getByRole('status')).toHaveTextContent('Map preview is off');
  });
});
