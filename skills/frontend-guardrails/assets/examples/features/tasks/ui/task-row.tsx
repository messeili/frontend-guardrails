import { format } from 'date-fns'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/shared/ui/primitives/badge'
import { type Task, taskStatusLabelKey } from '@/features/tasks/domain/task'

interface TaskRowProps {
  task: Task
}

/** One task: title, status and due date. */
export function TaskRow({ task }: TaskRowProps) {
  const { t } = useTranslation()
  return (
    <div className='flex items-center gap-3 px-4 py-3'>
      <span className='text-foreground flex-1 truncate'>{task.title}</span>
      <Badge variant='secondary'>{t(taskStatusLabelKey[task.status])}</Badge>
      <span className='text-muted-foreground text-end text-sm'>
        {task.due.kind === 'date'
          ? format(task.due.iso, 'PP')
          : t('tasks.list.noDueDate')}
      </span>
    </div>
  )
}
