'use client';

import { useState, type FormEvent } from 'react';
import { Button } from './button';

export function CreateTaskDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (title: string) => void }) {
  const [title, setTitle] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = title.trim();
    if (value) onCreate(value);
  }

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-ink/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form role="dialog" aria-modal="true" aria-labelledby="create-title" onSubmit={submit} className="w-full max-w-lg border border-rule bg-surface p-5 sm:p-7">
        <div className="flex items-center justify-between"><h2 id="create-title" className="font-display text-section font-semibold">Create task</h2><Button onClick={onClose}>Close</Button></div>
        <label htmlFor="new-task-title" className="mt-6 block text-sm font-semibold">Task title</label>
        <input id="new-task-title" autoFocus required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-2 h-12 w-full border border-rule bg-paper px-3" placeholder="Describe the work" />
        <p className="mt-2 text-xs text-ink-muted">Preview only. This task is not sent to a server.</p>
        <div className="mt-6 flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary">Add task</Button></div>
      </form>
    </div>
  );
}
