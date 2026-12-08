import * as z from 'zod'
import type { CreateTaskRequest } from '@/features/tasks/api/tasks'

/** Static schema; messages are translation keys that <FormError> translates. */
export const taskFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'tasks.form.titleRequired')
    .max(120, 'tasks.form.titleTooLong'),
  dueDate: z.string(),
})

export type TaskFormValues = z.infer<typeof taskFormSchema>

/** Every field has a default, so inputs never switch from uncontrolled to controlled. */
export const taskFormDefaults: TaskFormValues = { title: '', dueDate: '' }

/** Validated form values to the request body; an empty date is left out. */
export function toCreateTaskRequest(values: TaskFormValues): CreateTaskRequest {
  return { title: values.title, dueDate: values.dueDate || undefined }
}
