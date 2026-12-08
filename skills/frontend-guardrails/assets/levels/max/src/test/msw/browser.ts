import { setupWorker } from 'msw/browser'
import { handlers } from '@/test/msw/handlers'

/** Browser worker for `VITE_API_MOCKS=true` (local dev without a backend, E2E). */
export const worker = setupWorker(...handlers)
