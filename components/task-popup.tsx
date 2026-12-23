'use client';

import { createContext, useContext, useState, type MouseEvent, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { WorkDialog } from './work-dialog';

const NewTaskForm = dynamic(() => import('../app/(app)/tasks/new/new-task-form'));
const TaskDetail = dynamic(() => import('./task-detail-screen').then((module) => module.TaskDetailScreen));
type PopupRequest = { id: string; opener: HTMLAnchorElement };
const OpenTask = createContext<((request: PopupRequest) => void) | null>(null);

export function useTaskLink() {
  const open = useContext(OpenTask);
  return (id: string) => ({
    href: '/tasks/' + encodeURIComponent(id),
    'aria-haspopup': 'dialog' as const,
    onClick: open ? (event: MouseEvent<HTMLAnchorElement>) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      open({ id, opener: event.currentTarget });
    } : undefined,
  });
}

export function TaskPopupProvider({ children }: { children: ReactNode }) {
  return <TaskLayer key={usePathname()}>{children}</TaskLayer>;
}

function TaskLayer({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<PopupRequest | null>(null);
  return <OpenTask.Provider value={setActive}>
    {children}
    {active && <TaskPopup key={active.id} taskId={active.id} opener={active.opener} onClose={() => setActive(null)} />}
  </OpenTask.Provider>;
}

export function TaskPopup({ taskId, opener, onClose }: { taskId: string; opener?: HTMLAnchorElement; onClose?: () => void }) {
  const t = useTranslations('Tasks');
  const router = useRouter();
  const [child, setChild] = useState<PopupRequest | null>(null);
  const create = taskId === 'new';
  return <WorkDialog opener={opener} label={t(create ? 'newTask' : 'task')} close={onClose ?? (() => router.replace('/tasks'))}>
    <OpenTask.Provider value={setChild}>
      {create ? <NewTaskForm onCreated={onClose} /> : <TaskDetail taskId={taskId} onArchived={onClose} />}
      {child && <TaskPopup taskId={child.id} opener={child.opener} onClose={() => setChild(null)} />}
    </OpenTask.Provider>
  </WorkDialog>;
}
