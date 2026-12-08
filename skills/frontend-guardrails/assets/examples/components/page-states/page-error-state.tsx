import { AlertCircle, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

interface PageErrorStateProps {
  onRetry: () => void
}

/** Error state for a failed load, with a retry button. */
export function PageErrorState({ onRetry }: PageErrorStateProps) {
  const { t } = useTranslation()
  return (
    <div className='flex flex-col items-center gap-3 py-16 text-center'>
      <AlertCircle className='text-destructive size-8' />
      <p className='text-muted-foreground'>{t('common.errors.loadFailed')}</p>
      <Button variant='outline' size='sm' onClick={onRetry}>
        <RefreshCw className='me-2 size-4' />
        {t('common.actions.retry')}
      </Button>
    </div>
  )
}
