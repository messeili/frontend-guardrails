import { useEffect } from 'react'
import * as Sentry from '@sentry/react'

/** Sends an error to monitoring once per error object. */
export function useReportError(error: unknown) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])
}
