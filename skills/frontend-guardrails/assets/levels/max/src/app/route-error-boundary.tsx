import { AlertTriangle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useRouteError } from 'react-router-dom'
import { Button } from '@/shared/ui/primitives/button'
import { useReportError } from '@/app/use-report-error'

/**
 * `errorElement` for every route: a crash in one page shows this instead of a
 * blank app, and the error goes to monitoring once.
 */
export function RouteErrorBoundary() {
  const { t } = useTranslation()
  const error = useRouteError()
  useReportError(error)
  return (
    <div className='flex flex-col items-center gap-4 py-24 text-center'>
      <AlertTriangle className='text-destructive size-10' />
      <p className='text-foreground text-lg'>{t('common.errors.pageCrashed')}</p>
      <Button onClick={() => window.location.reload()}>
        {t('common.actions.reload')}
      </Button>
    </div>
  )
}
