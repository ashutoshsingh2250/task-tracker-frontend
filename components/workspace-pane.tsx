import type { WorkspaceView } from '../features/preview-data';
import { AuditScreen } from './workspaces/audit-screen';
import { AdminScreen } from './workspaces/admin-screen';
import { LeaveScreen } from './workspaces/leave-screen';
import { NotificationsScreen } from '../features/notifications/notifications-screen';
import { ReportsScreen } from './workspaces/reports-screen';
import { TimesheetsScreen } from './workspaces/timesheets-screen';

export function WorkspacePane({ view }: { view: WorkspaceView }) {
  switch (view) {
    case 'Leave': return <LeaveScreen />;
    case 'Timesheets': return <TimesheetsScreen />;
    case 'Notifications': return <NotificationsScreen />;
    case 'Reports': return <ReportsScreen />;
    case 'Audit': return <AuditScreen />;
    case 'Admin': return <AdminScreen />;
    default: return null;
  }
}
