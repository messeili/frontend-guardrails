import { AlertTriangle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/primitives/button'

/**
 * `errorElement` of the root route (and any route that should fail on its
 * own): a crash shows this instead of a blank app. Max level adds reporting.
 */
export function RouteErrorBoundary() {
  const { t } = useTranslation()
  return (
    <div className='flex flex-col items-center gap-4 py-24 text-center'>
      <AlertTriangle className='size-10 text-destructive' />
      <p className='text-foreground text-lg'>
        {t('common.errors.pageCrashed')}
      </p>
      <Button onClick={() => window.location.reload()}>
        {t('common.actions.reload')}
      </Button>
    </div>
  )
}
