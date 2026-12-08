import { Skeleton } from '@/shared/ui/primitives/skeleton'

const ROWS = ['a', 'b', 'c', 'd', 'e']

/** Loading placeholder for list and table pages. */
export function TableSkeleton() {
  return (
    <div className='flex flex-col gap-2'>
      {ROWS.map((row) => (
        <Skeleton key={row} className='h-10 w-full' />
      ))}
    </div>
  )
}
