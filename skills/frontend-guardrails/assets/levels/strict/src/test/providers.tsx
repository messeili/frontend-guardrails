import type { ReactNode } from 'react'
import { type QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { NuqsTestingAdapter } from 'nuqs/adapters/testing'

interface TestProvidersProps {
  client: QueryClient
  searchParams: string
  children: ReactNode
}

/** App providers for tests: query cache and URL state. */
export function TestProviders({
  client,
  searchParams,
  children,
}: TestProvidersProps) {
  return (
    <QueryClientProvider client={client}>
      <NuqsTestingAdapter searchParams={searchParams}>
        {children}
      </NuqsTestingAdapter>
    </QueryClientProvider>
  )
}
