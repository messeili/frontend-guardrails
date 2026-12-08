import { AlertCircle, RefreshCw } from 'lucide-react'
import { Button } from '@/shared/ui/primitives/button'

interface PageErrorStateProps {
  message: string
  retryLabel: string
  onRetry: () => void
}

/**
 * Error state for a failed load, with a retry button. Business-agnostic: the
 * caller passes the (translated) text, so this works in any app and language.
 */
export function PageErrorState({
  message,
  retryLabel,
  onRetry,
}: PageErrorStateProps) {
  return (
    <div className='flex flex-col items-center gap-3 py-16 text-center'>
      <AlertCircle className='size-8 text-destructive' />
      <p className='text-muted-foreground'>{message}</p>
      <Button variant='outline' size='sm' onClick={onRetry}>
        <RefreshCw className='me-2 size-4' />
        {retryLabel}
      </Button>
    </div>
  )
}
