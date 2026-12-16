'use client';

import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { clampSlideValue, shouldCompleteSlide, SLIDE_KEY_STEP } from '../lib/slide-track';

type SlideTrackProps = {
  action: 'IN' | 'OUT';
  disabled?: boolean;
  busy?: boolean;
  label: string;
  handleLabel: string;
  onComplete: () => void;
};

export function SlideTrack({ action, disabled = false, busy = false, label, handleLabel, onComplete }: SlideTrackProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(0);
  const [dragging, setDragging] = useState(false);
  const locked = disabled || busy;

  function completeIfReady(next: number) {
    if (!shouldCompleteSlide(next)) return;
    setValue(100);
    setDragging(false);
    onComplete();
  }

  function moveTo(clientX: number) {
    const bounds = trackRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const next = clampSlideValue(((clientX - bounds.left) / bounds.width) * 100);
    setValue(next);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!dragging || locked) return;
    moveTo(event.clientX);
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!dragging || locked) return;
    const bounds = trackRef.current?.getBoundingClientRect();
    const next = bounds ? clampSlideValue(((event.clientX - bounds.left) / bounds.width) * 100) : value;
    setDragging(false);
    if (shouldCompleteSlide(next)) completeIfReady(next);
    else setValue(0);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (locked) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault();
      setValue((current) => clampSlideValue(current + SLIDE_KEY_STEP));
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      setValue((current) => clampSlideValue(current - SLIDE_KEY_STEP));
    } else if (event.key === 'Enter' && shouldCompleteSlide(value)) {
      event.preventDefault();
      completeIfReady(value);
    }
  }

  return (
    <div
      ref={trackRef}
      role="slider"
      aria-label={action === 'IN' ? 'Check in' : 'Check out'}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      aria-valuetext={label}
      aria-disabled={locked}
      tabIndex={locked ? -1 : 0}
      onKeyDown={handleKeyDown}
      onPointerDown={(event) => {
        if (locked) return;
        if ('setPointerCapture' in event.currentTarget) event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
        moveTo(event.clientX);
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => { setDragging(false); setValue(0); }}
      className={`relative flex h-14 w-full lg:h-16 touch-pan-y select-none items-center overflow-hidden rounded-full border border-rule bg-surface ${locked ? 'cursor-not-allowed opacity-60' : 'cursor-grab active:cursor-grabbing'}`}
      data-motion={dragging ? 'dragging' : 'idle'}
    >
      <span aria-hidden="true" className="absolute inset-y-0 start-0 bg-signal/25 transition-[width] duration-150" style={{ width: `${value}%` }} />
      <span aria-hidden="true" className="relative z-10 mx-auto max-w-full truncate px-12 text-center text-sm font-semibold text-ink sm:px-16">
        {busy ? (action === 'IN' ? 'Checking in…' : 'Checking out…') : label}
      </span>
      <span
        aria-hidden="true"
        className="absolute top-1/2 start-1.5 z-20 grid h-11 w-11 shrink-0 -translate-y-1/2 place-items-center rounded-full bg-signal p-0 text-xs font-bold text-ink-on-signal transition-[inset-inline-start] duration-150 sm:h-12 sm:w-12"
        style={{ insetInlineStart: `clamp(0.375rem, calc(${Math.min(value, 100)}% - 1.5rem), calc(100% - 3rem))` }}
      >
        {handleLabel}
      </span>
    </div>
  );
}
