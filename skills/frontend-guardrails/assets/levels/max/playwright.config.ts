import { defineConfig, devices } from '@playwright/test'

const CI = process.env.CI !== undefined

// E2E against the production build with the API mocked by MSW in the browser
// (VITE_API_MOCKS=true), so runs are deterministic. ADAPT: set E2E_BASE_URL to
// run the same specs against a staging deployment instead.
const external = process.env.E2E_BASE_URL

export default defineConfig({
  testDir: 'e2e',
  testIgnore: ['visual.spec.ts'],
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: external ?? 'http://localhost:4173',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer:
    external === undefined
      ? {
          command: 'pnpm build:e2e && pnpm preview --port 4173 --strictPort',
          url: 'http://localhost:4173',
          reuseExistingServer: !CI,
          timeout: 180_000,
        }
      : undefined,
})
