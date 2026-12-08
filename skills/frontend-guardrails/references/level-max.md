# Level 3: max

Not yet run end to end (core and strict were verified on a fresh Vite 8 app on 2026-12-08). Treat config details here as a first draft: run each check once and fix the config before making it required.

Adds on top of strict. Files are in `assets/levels/max/`. Merge `package.fragment.json` scripts. These checks are slower, so they run in CI only, never in git hooks.

## 1. End-to-end smoke tests with accessibility scans (Playwright + axe)

`pnpm add -D @playwright/test @axe-core/playwright && pnpm exec playwright install --with-deps chromium`

- `playwright.config.ts`: desktop and mobile projects, against `pnpm build:e2e` (a production build with `--mode e2e`) served by `vite preview`. `.env.e2e` sets `VITE_API_MOCKS=true`, so the API is MSW in the browser and runs are deterministic. Set `E2E_BASE_URL` to run the same specs against staging.
- `src/test/msw/browser.ts` (from `assets/levels/max/`), then mock mode in `src/main.tsx` (add `API_MOCKS` to the env schema as a `'true' | 'false'` string mapped to a boolean):

```ts
async function start() {
  if (env.API_MOCKS) {
    const { worker } = await import('@/test/msw/browser')
    await worker.start({ onUnhandledFrame: 'error' })
  }
  ReactDOM.createRoot(root).render(app)
}
void start()
```

- `e2e/smoke.spec.ts`: one spec per critical flow (ADAPT), each ending with an axe scan (WCAG 2.2 AA), plus a keyboard flow with focus assertions. Substitute the app’s actual controls and expected initial focus. For RTL products, use the real language picker in the dark-mode test and check document direction. Omit the locale case for single-direction products.

Enforced by: `pnpm test:e2e` in CI, required check.

## 2. Visual regression (free path)

`pnpm add -D http-server`. `playwright.visual.config.ts` + `e2e/visual.spec.ts` screenshot every story in light and dark from `storybook-static`. Baselines are committed next to the spec. Generate and update them only inside the Playwright Docker image CI uses (`mcr.microsoft.com/playwright:v<same version as @playwright/test>-noble`), or font rendering differs and everything fails. Opt a story out with `tags: ['!visual']`.

Paid alternative: Chromatic (`pnpm add -D chromatic`, `pnpm exec chromatic --exit-zero-on-changes=false`) gives review UI and TurboSnap. Watch the snapshot quota on large Storybooks.

## 3. Lighthouse CI budgets

`pnpm add -D @lhci/cli`. `pnpm lhci` builds in e2e mode (API mocked) and audits that build, so pages render with data. `lighthouserc.json`: performance ≥ 0.9, accessibility ≥ 0.95, LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms on the built `dist/`. Results stay on the CI filesystem (no public upload). Pages behind sign-in need a mock-mode build or a scripted login (see the LHCI docs) before they can be audited.

## 4. Error monitoring (Sentry)

`pnpm add @sentry/react` (+ `@sentry/vite-plugin` for source-map upload in CI, token as a CI secret). Files: `src/app/monitoring.ts` (`initMonitoring()` in `main.tsx`, production only, no PII), `src/app/use-report-error.ts`, and `src/app/route-error-boundary.tsx`, which replaces the core one with a reporting version. Add `SENTRY_DSN` (optional) and `APP_ENV` to the env schema.

Rule: routes that should fail on their own get `errorElement: <RouteErrorBoundary />` too (review; the root route has it from core). The user creates the Sentry project and DSN.

## 5. Review process

- `.github/CODEOWNERS` (Bitbucket: default reviewers or `.bitbucket/CODEOWNERS`): guardrail files need a lead's review, so nobody loosens a rule or raises the baseline unnoticed.
- `scripts/check-pr-size.mjs`: warns over 400 changed lines, fails over 1000 (lockfiles, generated code and snapshots excluded). `pnpm pr:size` in CI.
- Host settings (user action): required checks, required approvals, no force-push on `develop`/`master`.

## CI additions

Uncomment every `# max` step. E2E and visual run in the Playwright image as separate parallel jobs.
