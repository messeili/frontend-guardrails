import { defineConfig, devices } from '@playwright/test'

// Visual regression over the static Storybook build: one screenshot per story
// and theme. Baselines are committed; update them with `pnpm test:visual
// --update-snapshots` inside the same Playwright Docker image CI uses, or
// fonts render differently and every snapshot fails.
export default defineConfig({
  testDir: 'e2e',
  testMatch: ['visual.spec.ts'],
  forbidOnly: process.env.CI !== undefined,
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled' } },
  use: { baseURL: 'http://localhost:6006', ...devices['Desktop Chrome'] },
  webServer: {
    command: 'pnpm exec http-server storybook-static -p 6006 -s',
    url: 'http://localhost:6006/index.json',
    reuseExistingServer: process.env.CI === undefined,
  },
})
