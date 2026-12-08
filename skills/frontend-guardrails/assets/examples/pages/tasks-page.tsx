import { useTranslation } from 'react-i18next'
import { TaskForm, TaskList } from '@/features/tasks'

/**
 * Route screen: composes features and lays them out. No data fetching, no
 * business rules; those live in the features.
 */
export function TasksPage() {
  const { t } = useTranslation()
  return (
    <main className='mx-auto flex max-w-2xl flex-col gap-8 p-6'>
      <h1 className='font-semibold text-2xl'>{t('tasks.page.title')}</h1>
      <TaskForm onCreated={() => undefined} />
      <TaskList />
    </main>
  )
}
