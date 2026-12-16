import { TodayScreen } from '../../../features/attendance/today-screen';
import { SetupChecklist } from '../../../components/workspaces/setup-checklist';

export const instant = false;

export default function TodayPage() {
  return <><SetupChecklist compact /><TodayScreen /></>;
}
