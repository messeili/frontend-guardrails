import path from 'node:path'
import { defineConfig } from 'vitest/config'

// Tests call the API on jsdom's own origin: jsdom enforces CORS, so a mocked
// response from another origin fails as "Network Error".
const TEST_ORIGIN = 'http://localhost:3000'

// Two projects: `unit` (jsdom, below) and `storybook`, which
// `storybook add @storybook/addon-vitest` appends to `projects` and which runs
// every story as a browser test with the a11y checks.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: {
    coverage: {
      provider: 'v8',
      // Business rules and pure helpers carry the coverage bar.
      include: ['src/**/domain/**', 'src/shared/lib/**', 'src/features/*/api/**'],
      exclude: ['**/*.test.*', '**/*.stories.*'],
      // ADAPT: greenfield keeps these. Brownfield starts at today's numbers;
      // autoUpdate raises the thresholds as coverage grows, never lowers them.
      thresholds: {
        lines: 90,
        functions: 90,
        branches: 85,
        statements: 90,
        autoUpdate: true,
      },
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'jsdom',
          environmentOptions: { jsdom: { url: TEST_ORIGIN } },
          env: { VITE_API_BASE_URL: TEST_ORIGIN },
          setupFiles: ['src/test/setup.ts'],
          include: ['src/**/*.test.{ts,tsx}'],
          restoreMocks: true,
        },
      },
    ],
  },
})
