'use client';

import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { clampSlideValue, shouldCompleteSlide, SLIDE_KEY_STEP } from '../lib/slide-track';

type SlideTrackProps = {
  busyLabel: string;
  disabled?: boolean;
  busy?: boolean;
  accessibleLabel: string;
  label: string;
  handleLabel: string;
  onComplete: () => void;
};

export function SlideTrack({ accessibleLabel, busyLabel, disabled = false, busy = false, label, handleLabel, onComplete }: SlideTrackProps) {
  const drag = useRef<{ id: number; start: number; travel: number } | null>(null);
  const [value, setValue] = useState(0);
  const [dragging, setDragging] = useState(false);
  const locked = disabled || busy;

  const progress = busy ? 100 : value;

  function reset() {
    drag.current = null;
    setDragging(false);
    setValue(0);
  }

  function startDrag(event: PointerEvent<HTMLSpanElement>) {
    if (locked || drag.current || !event.isPrimary || event.button !== 0) return;
    const handle = event.currentTarget;
    const travel = handle.parentElement!.clientWidth - handle.offsetWidth;
    if (travel <= 0) return;
    handle.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, start: event.clientX, travel };
    setValue(0);
    setDragging(true);
  }

  function updateDrag(event: PointerEvent<HTMLSpanElement>) {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    if (locked) return reset();
    const next = clampSlideValue(100 * (event.clientX - active.start) / active.travel);
    if (event.type === 'pointermove') {
      setValue(next);
      return;
    }
    // Only a pending request holds the handle at the end. Confirmation can be cancelled.
    reset();
    if (shouldCompleteSlide(next)) onComplete();
  }

  function cancelDrag(event: PointerEvent<HTMLSpanElement>) {
    if (drag.current?.id === event.pointerId) reset();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (locked) return;
    if (event.key === 'Escape') return reset();
    if (drag.current) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault();
      setValue((current) => clampSlideValue(current + SLIDE_KEY_STEP));
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      setValue((current) => clampSlideValue(current - SLIDE_KEY_STEP));
    } else if (event.key === 'Enter' && shouldCompleteSlide(value)) {
      event.preventDefault();
      reset();
      if (!event.repeat) onComplete();
    }
  }

  return (
    <div
      role="slider"
      aria-label={accessibleLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progress}
      aria-valuetext={busy ? busyLabel : label}
      aria-disabled={locked}
      tabIndex={locked ? -1 : 0}
      onKeyDown={handleKeyDown}
      onBlur={reset}
      className={`slide-track relative flex min-h-14 w-full lg:min-h-16 touch-pan-y select-none items-center overflow-hidden rounded-full border border-rule bg-surface ${locked ? 'cursor-not-allowed opacity-60' : ''}`}
      data-motion={dragging ? 'dragging' : 'idle'}
    >
      <span aria-hidden="true" className="absolute inset-y-0 start-0 bg-signal/25" style={{ width: `${progress}%` }} />
      <span aria-hidden="true" className="relative mx-auto px-14 py-2 text-center text-sm font-semibold text-ink">
        {busy ? busyLabel : label}
      </span>
      <span className="absolute inset-x-1.5 inset-y-0">
        <span
          aria-hidden="true"
          onPointerDown={startDrag}
          onPointerMove={updateDrag}
          onPointerUp={updateDrag}
          onPointerCancel={cancelDrag}
          onLostPointerCapture={cancelDrag}
          className={`absolute top-1/2 grid h-11 w-11 shrink-0 -translate-y-1/2 place-items-center rounded-full bg-signal text-xs font-semibold text-ink-on-signal ${locked ? '' : 'cursor-grab active:cursor-grabbing'}`}
          style={{ insetInlineStart: `calc((100% - 2.75rem) * ${progress / 100})` }}
        >
          {handleLabel}
        </span>
      </span>
    </div>
  );
}
