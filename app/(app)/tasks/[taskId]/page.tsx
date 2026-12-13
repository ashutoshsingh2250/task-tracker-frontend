import { TaskDetailScreen } from '../../../../components/task-detail-screen';

export const instant = false;

export default async function TaskDetailPage({ params }: PageProps<'/tasks/[taskId]'>) {
  const { taskId } = await params;
  return <TaskDetailScreen taskId={taskId} />;
}
