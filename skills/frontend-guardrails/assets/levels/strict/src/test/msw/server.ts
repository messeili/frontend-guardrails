import { setupServer } from 'msw/node'
import { handlers } from '@/test/msw/handlers'

/** Node MSW server for Vitest; Storybook and the browser use the same handlers. */
export const server = setupServer(...handlers)
