import type { ReactElement } from 'react'
import { QueryClient } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { TestProviders } from '@/test/providers'
import '@/shared/i18n'

/** Renders with a fresh QueryClient (no retries) and the given URL query string. */
export function renderWithProviders(ui: ReactElement, searchParams = '') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(ui, {
    wrapper: ({ children }) => (
      <TestProviders client={client} searchParams={searchParams}>
        {children}
      </TestProviders>
    ),
  })
}
