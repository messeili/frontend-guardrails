import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
// ADAPT: the adapter matching the installed react-router major (v7 or v8).
import { NuqsAdapter } from 'nuqs/adapters/react-router/v8'
import { RouterProvider } from 'react-router'
import { Toaster } from 'sonner'
import { queryClient } from '@/shared/api/query-client'
import '@/shared/i18n'
import '@/index.css'
import { env } from '@/shared/config/env'
import { router } from '@/app/router'

// Dev only: lazy, so the devtools never ship in production builds.
const ReactQueryDevtools = env.DEV
  ? lazy(() =>
      import('@tanstack/react-query-devtools').then((m) => ({
        default: m.ReactQueryDevtools,
      }))
    )
  : undefined

const root = document.getElementById('root')
if (root === null) {
  throw new Error('index.html has no #root element')
}

// ADAPT: ThemeProvider and LanguageProvider (sets document.dir) wrap the router.
createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <NuqsAdapter>
        <RouterProvider router={router} />
      </NuqsAdapter>
      <Toaster />
      {ReactQueryDevtools !== undefined && (
        <Suspense>
          <ReactQueryDevtools />
        </Suspense>
      )}
    </QueryClientProvider>
  </StrictMode>
)
