import * as Sentry from '@sentry/react'
import { env } from '@/shared/config/env'

/** Starts error monitoring in deployed builds only. Call once from main.tsx. */
export function initMonitoring() {
  if (!env.PROD || env.SENTRY_DSN === undefined) {
    return
  }
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.APP_ENV,
    // ADAPT: sample rates. Never send PII: no user emails or names in context.
    tracesSampleRate: 0.1,
    sendDefaultPii: false,
  })
}
