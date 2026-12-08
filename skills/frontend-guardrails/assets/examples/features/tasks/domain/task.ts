import type {
  ListTasksParams,
  TaskDto,
  TaskPageDto,
  TaskStatusDto,
} from '@/features/tasks/api/tasks'
import type { TranslationKey } from '@/shared/types/i18n'

/** One task as every screen renders it: no optional fields left to check. */
export interface Task {
  id: number
  title: string
  status: TaskStatusDto
  due: { kind: 'none' } | { kind: 'date'; iso: string }
}

/** Translation key per status; a new status fails tsc until it has a label. */
export const taskStatusLabelKey: Record<TaskStatusDto, TranslationKey> = {
  TODO: 'tasks.status.todo',
  IN_PROGRESS: 'tasks.status.inProgress',
  DONE: 'tasks.status.done',
}

/** Maps an API task to the view model; rows without an id are dropped. */
function toTask(dto: TaskDto): Task | undefined {
  if (dto.id === undefined) {
    return undefined
  }
  return {
    id: dto.id,
    title: dto.title ?? '',
    status: dto.status ?? 'TODO',
    due:
      typeof dto.dueDate === 'string'
        ? { kind: 'date', iso: dto.dueDate }
        : { kind: 'none' },
  }
}

/** Task rows of one page, in API order. */
export function toTasks(page: TaskPageDto): Task[] {
  return (page.content ?? [])
    .map(toTask)
    .filter((task): task is Task => task !== undefined)
}

/** URL filters to request params; an absent filter (null in the URL) is left out. */
export function toListTasksParams(
  status: TaskStatusDto | null,
  page: number,
  size: number
): ListTasksParams {
  return { status: status ?? undefined, page, size }
}

/** What the task list shows; the component switches on `kind`. */
export type TaskListView =
  | { kind: 'ready'; tasks: Task[] }
  | { kind: 'failed' }
  | { kind: 'loading' }

/** Data first, then error, then loading: a failed refetch keeps showing data. */
export function toTaskListView(
  tasks: Task[] | undefined,
  failed: boolean
): TaskListView {
  if (tasks !== undefined) {
    return { kind: 'ready', tasks }
  }
  return failed ? { kind: 'failed' } : { kind: 'loading' }
}
