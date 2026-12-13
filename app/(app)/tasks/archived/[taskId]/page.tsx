import { ArchivedTaskRestore } from '../../../../../components/archived-task-restore';

export const instant = false;

export default async function ArchivedTaskPage({ params }: PageProps<'/tasks/archived/[taskId]'>) {
  const { taskId } = await params;
  return <ArchivedTaskRestore taskId={taskId} />;
}
