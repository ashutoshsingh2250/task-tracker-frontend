import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SlideTrack } from '../../components/slide-track';

afterEach(cleanup);

describe('SlideTrack', () => {
  it('requires the 85 percent threshold before Enter completes the action', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<SlideTrack busyLabel="Checking in…" accessibleLabel="Check in" label="Slide to check in" handleLabel="In" onComplete={onComplete} />);
    const slider = screen.getByRole('slider', { name: 'Check in' });
    await user.click(slider);
    for (let index = 0; index < 8; index += 1) await user.keyboard('{ArrowRight}');
    await user.keyboard('{Enter}');
    expect(onComplete).not.toHaveBeenCalled();
    await user.keyboard('{ArrowRight}');
    await user.keyboard('{Enter}');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('keeps the handle circular and fully inside the track', () => {
    const onComplete = vi.fn();
    render(<SlideTrack busyLabel="Checking in…" accessibleLabel="Check in" label="Slide to check in" handleLabel="In" onComplete={onComplete} />);
    const slider = screen.getByRole('slider', { name: 'Check in' });
    const handle = slider.querySelector('[aria-hidden="true"].absolute.top-1\\/2');
    expect(handle).toHaveClass('h-11', 'w-11', 'rounded-full', 'shrink-0', '-translate-y-1/2', 'bg-signal', 'text-ink-on-signal');
    expect(handle).toHaveStyle({ insetInlineStart: 'clamp(0.375rem, calc(0% - 1.5rem), calc(100% - 3rem))' });
  });
  it('does not complete while disabled or busy', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<SlideTrack busyLabel="Checking out…" accessibleLabel="Check out" busy label="Checking out" handleLabel="Out" onComplete={onComplete} />);
    const slider = screen.getByRole('slider', { name: 'Check out' });
    expect(slider).toHaveAttribute('aria-disabled', 'true');
    await user.keyboard('{ArrowRight}{Enter}');
    expect(onComplete).not.toHaveBeenCalled();
  });
});
