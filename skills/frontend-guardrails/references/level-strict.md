# Level 2: strict

Adds on top of core. Files are in `assets/levels/strict/` (mirrors the repo root); merge `package.fragment.json` scripts and `lint-staged` into `package.json`. Install with plain `pnpm add -D <pkgs>` so the newest version that passed `minimumReleaseAge` is pinned; do not copy version numbers from memory.

Each section: what, install, files, how it is enforced. Uncomment the matching `# strict` steps in the CI file and add the pre-push lines listed at the end.

## 1. Supply chain (greenfield: before the first install, see SKILL step 1)

- `pnpm-workspace.yaml` (pnpm ≥ 10.16 only): `minimumReleaseAge: 10080` (7 days), `onlyBuiltDependencies` allow-list, `strictDepBuilds: true`. Run `pnpm ignored-builds` first and put every dependency that legitimately builds (esbuild, swc, msw, sharp…) on the allow-list in the same commit, or `pnpm install` fails for everyone. npm/yarn repos: no equivalent setting; use Renovate's `minimumReleaseAge` and `npm ci --ignore-scripts` where possible.
- `renovate.json`: same 7-day delay, pinned versions, lint tooling grouped (a new lint version moves the baseline, so it is updated and re-baselined in one PR). Set the base-branch option for your Renovate version if the base is not the default branch. Install the Renovate app on the repo (user action).
- Secrets: `pnpm add -D secretlint` (v14+ has the recommended preset built in), `.secretlintrc.json`, `.secretlintignore`. lint-staged runs it on every staged file; CI runs `pnpm secrets`.
- CI: `pnpm install --frozen-lockfile` (already) + `pnpm audit:prod`.

## 2. Orval: Zod schemas and MSW mocks from the OpenAPI docs

Replace `orval.config.ts` with the strict one. Besides the React Query hooks and types it now emits:
- `mock: true`: MSW handlers with fake data per tag (`pnpm add -D msw @faker-js/faker`). Spread the generated `get…Mock()` lists into `src/test/msw/handlers.ts`.
- `zod`: a Zod schema per operation in `src/shared/api/generated/zod`.

Rule: `domain/` mappers parse the response with the generated schema before mapping (Orval names them after the operation: `ListTasksResponse.parse(dto)`), so a backend contract change fails loudly at the boundary instead of as `undefined` deep in a component. Once all mappers parse, turn on `@typescript-eslint/no-unnecessary-condition` (tier 2 first), which AGENTS.md keeps off until responses are parsed.

## 3. Tests: Vitest + Testing Library + MSW

`pnpm add -D vitest @vitest/coverage-v8 jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event msw @faker-js/faker`

`vitest.config.ts` runs unit tests on jsdom's own origin (`http://localhost:3000`, also used as `VITE_API_BASE_URL` in tests): jsdom enforces CORS, so mocks on another origin fail as "Network Error". MSW 3 calls the unhandled-request option `onUnhandledFrame` (MSW 2: `onUnhandledRequest`).

Files: `vitest.config.ts` (project `unit`), `src/test/setup.ts` (MSW server, `onUnhandledFrame: 'error'`), `src/test/msw/{handlers,server}.ts`, `src/test/render.tsx` + `providers.tsx` (`renderWithProviders` with QueryClient + `NuqsTestingAdapter`, so components that read URL state via nuqs are testable). Examples: `assets/examples/features/tasks/**/*.test.ts(x)`.

ESLint: add a block for `src/**/*.test.{ts,tsx}` and `src/test/**` turning off `i18next/no-literal-string` (tests assert on rendered text) and adding Vitest globals if used. Nothing else is relaxed.

Enforced by: coverage thresholds on `domain/`, `shared/lib/`, `features/*/api/` with `autoUpdate` (thresholds rise with coverage and never fall: a coverage ratchet; commit the updated `vitest.config.ts`); tests on changed files at pre-push; `pnpm test:coverage` in CI. Brownfield: set the thresholds to today's numbers on day one.

## 4. Storybook: stories as docs, render tests and a11y tests

```bash
pnpm dlx create-storybook@<version> --yes --no-dev   # see the note on versions below
pnpm remove @chromatic-com/storybook @storybook/addon-mcp   # unless the team uses them
pnpm add -D -E @storybook/addon-themes@<same storybook version> msw-storybook-addon
pnpm add -D -E @vitest/browser@<vitest version> @vitest/browser-playwright@<vitest version> @vitest/ui@<vitest version>
pnpm exec msw init public --save            # service worker for Storybook and mock mode
pnpm exec playwright install chromium
```

`create-storybook` adds `@storybook/addon-vitest` and `@storybook/addon-a11y` and appends the `storybook` project to `vitest.config.ts`; delete its sample `src/stories/`. Pin `@vitest/browser`, `@vitest/browser-playwright` and `@vitest/ui` to the installed `vitest` version: otherwise pnpm installs several copies of Vitest and story tests fail with "Vitest failed to find the current suite".

Versions under the release-age rule: `pnpm create x@latest` and `pnpm dlx x@latest` fail when the latest release is younger than 7 days. `node scripts/aged-version.mjs create-storybook` prints the newest old-enough version (same for `shadcn` or any one-off CLI).

Then replace `.storybook/main.ts` and `.storybook/preview.tsx` with the templates: `a11y.test: 'error'` (violations fail; verified with Storybook 10.6), light and dark themes via `withThemeByClassName`, QueryClient + nuqs testing adapter decorators, the MSW loader (`msw-storybook-addon/csf3`, v3 API) with the shared handlers.

Enforced by:
- `pnpm test:stories` (CI): every story renders and passes axe.
- `scripts/check-stories.mjs` (pre-push and CI, `--base`): a component file added under `src/shared/ui/` (ADAPT the folders) without a sibling `*.stories.tsx` fails. `--all` lists existing gaps for brownfield planning.
- AGENTS.md "Stories" rules: one story per state.

## 5. i18n catalogue check

`scripts/check-locales.mjs` (pre-push and CI): every locale has exactly the reference locale's keys, no empty values, and every literal key used in code exists. Unused keys are reported only. Turn on typed keys (`CustomTypeOptions`) too.

## 6. Stricter TypeScript

Add to `tsconfig.app.json` (the `@tsconfig/strictest` set): `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`, `noImplicitOverride`, `noImplicitReturns`. Greenfield: always. Brownfield: only if `tsc` shows a number the team can fix in one PR; otherwise skip and note it.

## 7. Architecture: boundaries and cycles

- Feature boundaries are core already (`project/feature-public-api`). Strict adds a public `index.ts` per feature as a review rule.
- Cycles: `pnpm add -D dependency-cruiser`, `.dependency-cruiser.cjs`, `pnpm cycles` in CI.

## 8. Bundle budget

`pnpm add -D size-limit @size-limit/file`, `.size-limit.json` (ADAPT the paths and limits to the first build plus ~10%), `pnpm size` after `pnpm build` in CI. Lower the limits as code is split.

## 9. React Compiler

Greenfield gets it at core from the `react-compiler-ts` scaffold; the core lint rules (`react-hooks` v7) already enforce what it needs. Brownfield: enable it per the official React Compiler guide for the installed `@vitejs/plugin-react` (a Babel step; the SWC plugin does not run it), in annotation mode first, one feature at a time, with the test suite as the check.

## Hook and CI additions

`.husky/pre-push`: uncomment the strict lines at its end (tests on changed files vs the base, story check, locale check); they handle the first push, when no base branch exists yet.

CI: uncomment every `# strict` step.
