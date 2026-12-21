import { TaskWorkspace } from '../../../../components/task-workspace';

export const instant = false;

export default function TaskBoardPage() {
  return <TaskWorkspace initialView="board" />;
}
