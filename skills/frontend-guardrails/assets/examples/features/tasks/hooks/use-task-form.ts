import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { TASKS_ENDPOINT, useCreateTask } from '@/features/tasks/api/tasks'
import { invalidateQueriesByEndpoint } from '@/shared/api/query-invalidation'
import {
  taskFormDefaults,
  taskFormSchema,
  toCreateTaskRequest,
} from '@/features/tasks/domain/task-form'

/** Create-task form: validation through the resolver, submit through the mutation. */
export function useTaskForm(onCreated: () => void) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const form = useForm({
    resolver: zodResolver(taskFormSchema),
    defaultValues: taskFormDefaults,
    mode: 'onTouched',
  })
  const mutation = useCreateTask({
    onSuccess: () => invalidateQueriesByEndpoint(queryClient, TASKS_ENDPOINT),
  })
  const submit = form.handleSubmit((values) => {
    mutation.mutate(toCreateTaskRequest(values), {
      onSuccess: () => {
        toast.success(t('tasks.form.created'))
        form.reset()
        onCreated()
      },
    })
  })
  return { form, submit, isSaving: mutation.isPending }
}
