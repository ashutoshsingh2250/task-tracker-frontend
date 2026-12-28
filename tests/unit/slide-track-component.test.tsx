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
    expect(slider).toHaveAttribute('aria-valuenow', '0');
    await user.keyboard('{Enter}');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('ignores presses on the far end of the track', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    render(<SlideTrack busyLabel="Busy" accessibleLabel="Check out" label="Slide" handleLabel="Out" onComplete={onComplete} />);
    const slider = screen.getByRole('slider');
    vi.spyOn(slider, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 56));
    await user.pointer({ target: slider, coords: { clientX: 290 }, keys: '[MouseLeft]' });
    expect(onComplete).not.toHaveBeenCalled();
    expect(slider).toHaveAttribute('aria-valuenow', '0');
  });

  it('keeps the handle circular and fully inside the track', () => {
    const onComplete = vi.fn();
    render(<SlideTrack busyLabel="Checking in…" accessibleLabel="Check in" label="Slide to check in" handleLabel="In" onComplete={onComplete} />);
    const slider = screen.getByRole('slider', { name: 'Check in' });
    const handle = slider.querySelector('[aria-hidden="true"].absolute.top-1\\/2');
    expect(handle).toHaveClass('h-11', 'w-11', 'rounded-full', 'shrink-0', '-translate-y-1/2', 'bg-signal', 'text-ink-on-signal');
    expect(handle).toHaveStyle({ insetInlineStart: 'calc((100% - 2.75rem) * 0)' });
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
