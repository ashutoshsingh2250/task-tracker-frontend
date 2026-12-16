'use client';

import { useState, type FormEvent } from 'react';
import { Button } from './button';
import { Input } from './form-controls';
import { BottomSheet } from './overlay';

export function CreateTaskDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (title: string) => void }) {
  const [title, setTitle] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = title.trim();
    if (value) onCreate(value);
  }

  return (
    <BottomSheet titleId="create-title" onClose={onClose}>
      <form onSubmit={submit}>
        <div className="flex items-center justify-between"><h2 id="create-title" className="font-display text-section font-semibold">Create task</h2><Button onClick={onClose}>Close</Button></div>
        <div className="mt-6">
          <Input id="new-task-title" label="Task title" required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Describe the work" hint="Preview only. This task is not sent to a server." />
        </div>
        <div className="mt-6 flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button type="submit" variant="primary">Add task</Button></div>
      </form>
    </BottomSheet>
  );
}
