import { QueryClient } from '@tanstack/react-query'
import { AxiosError } from 'axios'
import { handleServerError } from '@/shared/api/handle-server-error'
import { env } from '@/shared/config/env'

const NO_RETRY_STATUSES = [401, 403, 404]

/** Retry server and network failures in production only; never auth or not-found. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (env.DEV || failureCount >= 3) {
    return false
  }
  const status =
    error instanceof AxiosError ? error.response?.status : undefined
  return status === undefined || !NO_RETRY_STATUSES.includes(status)
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: shouldRetry,
      refetchOnWindowFocus: env.PROD,
      staleTime: 10 * 1000,
    },
    mutations: {
      // Every mutation error is toasted once, here. Opt out per mutation with
      // meta: { skipGlobalErrorHandler: true }.
      onError: (error, _variables, _onMutateResult, context) => {
        if (context.meta?.skipGlobalErrorHandler === true) {
          return
        }
        handleServerError(error)
      },
    },
  },
})
