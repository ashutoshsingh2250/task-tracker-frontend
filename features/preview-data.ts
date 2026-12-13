import type { TaskRowData } from '../components/task-row';

export type PreviewTask = TaskRowData & {
  details: string;
  owner: { id: string; name: string; initials: string };
};

export const previewTasks: PreviewTask[] = [
  { id: 'OPS-284', title: 'Confirm conveyor inspection notes', status: 'In progress', dueLabel: '14:30', dueUrgent: true, priority: 'high', assigneeLabel: 'Asha Rao', details: 'Verify the east line inspection notes and attach the signed handover sheet.', owner: { id: 'asha', name: 'Asha Rao', initials: 'AR' } },
  { id: 'OPS-291', title: 'Reconcile packing material count', status: 'To do', dueLabel: '16:00', priority: 'medium', assigneeLabel: 'Dev Mehta', details: 'Compare the morning count against the stock ledger before the afternoon dispatch.', owner: { id: 'dev', name: 'Dev Mehta', initials: 'DM' } },
  { id: 'OPS-277', title: 'Prepare shift handover for line 3', status: 'Review', dueLabel: '17:15', priority: 'urgent', assigneeLabel: 'Asha Rao', details: 'Include open maintenance items and confirm the incoming supervisor has acknowledged them.', owner: { id: 'asha', name: 'Asha Rao', initials: 'AR' } },
  { id: 'OPS-268', title: 'Replace label roll at dispatch desk', status: 'Done', dueLabel: 'Done', priority: 'low', assigneeLabel: 'Nikhil Shah', details: 'Completed before the 10:00 dispatch window.', owner: { id: 'nikhil', name: 'Nikhil Shah', initials: 'NS' } },
];

export const workspaceViews = ['Today', 'Tasks', 'Attendance', 'Leave', 'Timesheets', 'Notifications', 'Reports', 'Audit', 'Admin'] as const;
export type WorkspaceView = (typeof workspaceViews)[number];
