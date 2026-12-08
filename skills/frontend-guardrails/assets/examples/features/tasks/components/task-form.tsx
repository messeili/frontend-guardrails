import { Controller } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { FormError } from '@/components/form/form-error'
import { useTaskForm } from '@/features/tasks/hooks/use-task-form'

interface TaskFormProps {
  onCreated: () => void
}

/** Create-task form; <FormError> translates the schema's message keys. */
export function TaskForm({ onCreated }: TaskFormProps) {
  const { t } = useTranslation()
  const { form, submit, isSaving } = useTaskForm(onCreated)
  return (
    <form onSubmit={submit} noValidate>
      <FieldGroup>
        <Controller
          control={form.control}
          name='title'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor='task-title'>{t('tasks.form.title')}</FieldLabel>
              <Input
                {...field}
                id='task-title'
                aria-invalid={fieldState.invalid}
              />
              <FormError error={fieldState.error} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name='dueDate'
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor='task-due'>{t('tasks.form.dueDate')}</FieldLabel>
              <Input
                {...field}
                id='task-due'
                type='date'
                aria-invalid={fieldState.invalid}
              />
              <FormError error={fieldState.error} />
            </Field>
          )}
        />
        <Button type='submit' disabled={isSaving} className='self-end'>
          {t('common.actions.save')}
        </Button>
      </FieldGroup>
    </form>
  )
}
