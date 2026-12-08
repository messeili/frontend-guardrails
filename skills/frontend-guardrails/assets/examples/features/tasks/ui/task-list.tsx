import { useTranslation } from 'react-i18next'
import { assertNever } from '@/shared/lib/assert-never'
import {
  EmptyState,
  PageErrorState,
  TableSkeleton,
} from '@/shared/ui/page-states'
import { useTaskList } from '@/features/tasks/hooks/use-task-list'
import { TaskRow } from '@/features/tasks/ui/task-row'

/** Task list body: rows, empty, error or loading, decided in domain/. */
export function TaskList() {
  const { t } = useTranslation()
  const { view, retry } = useTaskList()

  switch (view.kind) {
    case 'ready':
      if (view.tasks.length === 0) {
        return <EmptyState message={t('tasks.list.empty')} />
      }
      return (
        <ul className='divide-y divide-border'>
          {view.tasks.map((task) => (
            <li key={task.id}>
              <TaskRow task={task} />
            </li>
          ))}
        </ul>
      )
    case 'failed':
      return (
        <PageErrorState
          message={t('common.errors.loadFailed')}
          retryLabel={t('common.actions.retry')}
          onRetry={retry}
        />
      )
    case 'loading':
      return <TableSkeleton />
    default:
      return assertNever(view, null)
  }
}
