import { useQuery } from '@tanstack/react-query'
import { useQueryStates } from 'nuqs'
import { listTasksQueryOptions, type TaskStatusDto } from '@/features/tasks/api/tasks'
import {
  toListTasksParams,
  toTaskListView,
  toTasks,
} from '@/features/tasks/domain/task'
import { taskListParsers } from '@/features/tasks/url-state'

const PAGE_SIZE = 20

/** Task list for the current URL filters, mapped to view models. */
export function useTaskList() {
  const [filters, setFilters] = useQueryStates(taskListParsers)
  const query = useQuery({
    ...listTasksQueryOptions(
      toListTasksParams(filters.status, filters.page, PAGE_SIZE)
    ),
    select: toTasks,
  })
  return {
    view: toTaskListView(query.data, query.isError),
    status: filters.status,
    setStatus: (status: TaskStatusDto | null) =>
      void setFilters({ status, page: 0 }),
    retry: () => void query.refetch(),
  }
}
