import type { RequestHandler } from 'msw'

// One shared set of default responses for tests, Storybook and local mock mode.
// With Orval mocks on (orval.config.ts `mock: true`), spread the generated
// `get…Mock()` handler lists here; override per test with server.use(...).
export const handlers: RequestHandler[] = []
