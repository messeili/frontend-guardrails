import {
  queryOptions,
  type UseMutationOptions,
  useMutation,
} from '@tanstack/react-query'
import { httpClient } from '@/shared/api/http-client'

// Wire types for an endpoint not in the OpenAPI spec yet. With Orval these come
// from src/shared/api/generated/model and the hooks below are generated.
export type TaskStatusDto = 'TODO' | 'IN_PROGRESS' | 'DONE'

export interface TaskDto {
  id?: number
  title?: string | null
  status?: TaskStatusDto
  dueDate?: string | null
}

export interface TaskPageDto {
  content?: TaskDto[]
  totalPages?: number
}

export interface ListTasksParams {
  status?: TaskStatusDto
  page: number
  size: number
}

export interface CreateTaskRequest {
  title: string
  dueDate?: string
}

export const TASKS_ENDPOINT = '/api/tasks'

/** Query key for the task list; starts with the endpoint path. */
const getListTasksQueryKey = (params: ListTasksParams) =>
  [TASKS_ENDPOINT, params] as const

/** Key and fetcher declared together, shared by useQuery, prefetch and setQueryData. */
export const listTasksQueryOptions = (params: ListTasksParams) =>
  queryOptions({
    queryKey: getListTasksQueryKey(params),
    queryFn: ({ signal }) =>
      httpClient<TaskPageDto>({
        url: TASKS_ENDPOINT,
        method: 'GET',
        params,
        signal,
      }),
  })

/** Create mutation; the feature hook owns invalidation and the toast. */
export const useCreateTask = (
  options?: UseMutationOptions<TaskDto, Error, CreateTaskRequest>
) =>
  useMutation({
    mutationFn: (body: CreateTaskRequest) =>
      httpClient<TaskDto>({ url: TASKS_ENDPOINT, method: 'POST', data: body }),
    ...options,
  })
