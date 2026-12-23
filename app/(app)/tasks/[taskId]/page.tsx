import { TaskPopup } from '../../../../components/task-popup';

export const instant = false;

export default async function TaskDetailPage({ params }: PageProps<'/tasks/[taskId]'>) {
  const { taskId } = await params;
  return <TaskPopup taskId={taskId} />;
}
