'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from './button';

export function DropdownMenu({ label, items }: { label: string; items: Array<{ id: string; label: string; onSelect: () => void }> }) {
  const [index, setIndex] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const open = index !== null && items.length > 0;

  useEffect(() => {
    if (!open) return;
    root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')[Math.min(index, items.length - 1)]?.focus();
  }, [open, index, items.length]);

  function close() {
    setIndex(null);
    root.current?.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')?.focus();
  }

  return (
    <div ref={root} className="relative min-w-0" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setIndex(null);
    }}>
      <Button disabled={!items.length} aria-expanded={open} aria-haspopup="menu" onClick={() => setIndex(open ? null : 0)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          setIndex(event.key === 'ArrowDown' ? 0 : items.length - 1);
        }}>{label}</Button>
      {open && (
        <div role="menu" aria-label={label} className="absolute start-0 z-20 mt-1 max-h-[50dvh] w-max max-w-[min(20rem,90vw)] overflow-y-auto border border-rule bg-surface py-1"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              close();
              return;
            }
            const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }[event.key];
            if (next === undefined) return;
            event.preventDefault();
            setIndex((next + items.length) % items.length);
          }}>
          {items.map((item) => (
            <button key={item.id} role="menuitem" type="button" tabIndex={-1}
              className="block min-h-11 w-full px-3 text-start [overflow-wrap:anywhere] hover:bg-primary-subtle focus:bg-primary-subtle focus-visible:-outline-offset-2"
              onClick={() => { close(); item.onSelect(); }}>{item.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export function CommandPalette({ label, items, onClose }: { label: string; items: Array<{ id: string; label: string }>; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const visible = items.filter((item) => item.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));

  return (
    <div role="dialog" aria-label={label} className="border border-rule bg-surface p-3" onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}>
      <input aria-label={label} value={query} onChange={(event) => { setQuery(event.target.value); setIndex(0); }} className="form-control w-full" onKeyDown={(event) => {
        if (event.key === 'ArrowDown') { event.preventDefault(); setIndex((current) => Math.min(current + 1, Math.max(visible.length - 1, 0))); }
        if (event.key === 'ArrowUp') { event.preventDefault(); setIndex((current) => Math.max(current - 1, 0)); }
      }} />
      <ul role="listbox" aria-label={label} className="mt-2">
        {visible.map((item, itemIndex) => <li key={item.id} role="option" aria-selected={itemIndex === index} className="min-h-11 px-2 py-2 text-sm">{item.label}</li>)}
      </ul>
    </div>
  );
}

export function Tabs({ label, tabs, value, onChange }: { label: string; tabs: Array<{ id: string; label: string; panel: ReactNode }>; value: string; onChange: (id: string) => void }) {
  const selected = tabs.find((tab) => tab.id === value) ?? tabs[0];
  return (
    <div>
      <div role="tablist" aria-label={label} className="flex gap-2">
        {tabs.map((tab) => <button key={tab.id} type="button" role="tab" id={`${tab.id}-tab`} aria-selected={tab.id === selected?.id} aria-controls={`${tab.id}-panel`} className="min-h-11 px-3 text-sm font-semibold" onClick={() => onChange(tab.id)}>{tab.label}</button>)}
      </div>
      {selected && <div role="tabpanel" id={`${selected.id}-panel`} aria-labelledby={`${selected.id}-tab`} className="pt-4">{selected.panel}</div>}
    </div>
  );
}

export function SegmentedControl({ label, options, value, onChange }: { label: string; options: Array<{ id: string; label: string }>; value: string; onChange: (id: string) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => <Button key={option.id} variant={option.id === value ? 'secondary' : 'quiet'} aria-pressed={option.id === value} onClick={() => onChange(option.id)}>{option.label}</Button>)}
    </div>
  );
}

export function FilterBar({ queryLabel, query, onQueryChange, resetLabel, onReset, children }: { queryLabel: string; query: string; onQueryChange: (value: string) => void; resetLabel: string; onReset: () => void; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-sm font-semibold">{queryLabel}<input value={query} onChange={(event) => onQueryChange(event.target.value)} className="form-control font-normal" /></label>
      {children}
      <Button onClick={onReset}>{resetLabel}</Button>
    </div>
  );
}
