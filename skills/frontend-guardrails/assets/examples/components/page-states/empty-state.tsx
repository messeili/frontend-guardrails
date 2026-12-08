import { Inbox } from 'lucide-react'

interface EmptyStateProps {
  message: string
}

/** Shown when a list loaded fine but has nothing in it. */
export function EmptyState({ message }: EmptyStateProps) {
  return (
    <div className='text-muted-foreground flex flex-col items-center gap-2 py-16 text-center text-sm'>
      <Inbox className='size-8' />
      {message}
    </div>
  )
}
