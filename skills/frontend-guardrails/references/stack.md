# Stack

Tested 2026-12-08 on a fresh app: Vite 8, React 19.3, TypeScript 6, React Router 8, ESLint 10, typescript-eslint 8, Biome 2.6, knip 6, Orval 8, Zod 4, nuqs 2.10, Vitest 5, MSW 3, Storybook 10.6. Install without version numbers and let the release-age rule and Renovate decide.

## Runtime and build

| Concern | Choice | Notes |
| --- | --- | --- |
| Language | TypeScript 6, `strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch` | `@/*` alias to `src/*` in tsconfig and Vite. Also `noUncheckedIndexedAccess` (on in the template). |
| UI | React 19 | React Compiler rules are linted (`eslint-plugin-react-hooks` v7). |
| Build | Vite 8 + `@vitejs/plugin-react` with the React Compiler preset | Optional `vite-plugin-pwa` (injectManifest). |
| Node / pm | Node 22 or 24 (`.nvmrc` 24), pnpm 10 via `corepack enable` | `engines` in package.json. |
| Routing | `react-router` v8 (v7 also works; v8 has no `react-router-dom`), one `createBrowserRouter` tree | Route guards as wrapper components (`ProtectedRoute`, `RoleRoute`, ...). |

## Data

| Concern | Choice | Notes |
| --- | --- | --- |
| Server state | `@tanstack/react-query` v5 | One `QueryClient` in `src/shared/api/query-client.ts`; global mutation error toast; opt out with `meta.skipGlobalErrorHandler`. Devtools lazy-loaded in dev only. |
| HTTP | `axios`, one instance (`src/shared/api/http-client.ts`) | Auth header, `Accept-Language`, 401 refresh queue with replay, forced logout on refresh failure. |
| API client codegen | `orval` (`orval.config.ts`) | `mode: 'tags-split'`, `client: 'react-query'`, `httpClient: 'axios'`, mutator = the shared instance. Output `src/shared/api/generated` is never hand-edited. Endpoints missing from the spec go in `features/<x>/api/` in the same style. |
| URL state | `nuqs` v2 with `nuqs/adapters/react-router/v8` (v7 for React Router 7) | Filters, pagination, tabs, wizard steps. `useSearchParams` is banned by Biome. Parsers live in a `url-state.ts` per feature. |
| Client state | `zustand` v5 | Only for global or cross-step state; always read through a selector. |
| Forms | `react-hook-form` + `zod` (v4) + `@hookform/resolvers` | Static schemas in `domain/`, messages are i18n keys, `<FormError>` translates. |
| Tables | `@tanstack/react-table` v8 | |
| Env | Zod-validated `src/shared/config/env.ts` | Throws at startup if a `VITE_*` var is missing. Code reads `env`, never `import.meta.env`. |

## UI

| Concern | Choice | Notes |
| --- | --- | --- |
| Styling | Tailwind v4 via `@tailwindcss/vite`, no `tailwind.config` | `src/index.css` is the only stylesheet: theme tokens in `:root` / `.dark` / `@theme inline`, helpers as `@utility`. `tw-animate-css`. |
| Components | shadcn/ui (default Base UI style; Radix style also fine), `cn` package, `Field` for forms | `src/shared/ui/primitives` is shadcn-managed: add with the CLI, not linted. |
| Variants | `class-variance-authority`, `cn` (shadcn's package; older setups: `clsx` + `tailwind-merge`) | |
| Icons | `lucide-react` | |
| Toasts | `sonner` | |
| i18n | `i18next`, `react-i18next`, `i18next-browser-languagedetector` | RTL via a `LanguageProvider` setting `document.dir`; logical classes only. |
| Dates | `date-fns` (dayjs and moment banned) | |
| Charts | `recharts` | Colors through `var(--chart-n)` tokens. |

Provider order in `src/main.tsx`:

```tsx
<QueryClientProvider client={queryClient}>
  <ThemeProvider>
    <LanguageProvider>
      <NuqsAdapter>
        <RouterProvider router={router} />
      </NuqsAdapter>
    </LanguageProvider>
  </ThemeProvider>
  {ReactQueryDevtools && <Suspense><ReactQueryDevtools /></Suspense>}
</QueryClientProvider>
```

## Quality tooling (dev dependencies, core level)

Strict and max add Vitest, Testing Library, MSW, Storybook, secretlint, dependency-cruiser, size-limit, Playwright, axe, Lighthouse CI and Sentry: see `level-strict.md` and `level-max.md`.

| Tool | Owns |
| --- | --- |
| `@biomejs/biome` 2.x (pinned exact) | Formatting (no semicolons, single quotes, 80 cols, LF), import order groups, Tailwind class sorting, core JS/TS, a11y, complexity and size limits. |
| `eslint` 10 flat config + `typescript-eslint` | Only what Biome cannot do: React hooks/Compiler rules, effect misuse, TanStack Query rules, i18n literal strings, Tailwind class validation, type-aware null/union rules, and the custom `project/*` guards. |
| `eslint-plugin-react-hooks` v7 | Rules of hooks plus React Compiler rules (`set-state-in-effect`, `purity`, `static-components`, ...). |
| `eslint-plugin-react-you-might-not-need-an-effect` | Derived state, effect chains, fetch-in-effect. |
| `@tanstack/eslint-plugin-query` | Recommended set + `prefer-query-options`. |
| `eslint-plugin-i18next` | `no-literal-string` in JSX text. |
| `eslint-plugin-better-tailwindcss` | Unknown classes (reads the theme from `src/index.css`), restricted classes (arbitrary colors, px font sizes, `!`), duplicates, conflicts. |
| `knip` | Unused files, exports, types, dependencies. Whole-project only: counted in the ratchet, `knip:changed` on pre-push, `lint:changed` in CI. |
| `react-doctor` (pinned exact) | React health scan: hook and effect misuse, render performance, query invalidation, a11y, security; 0–100 score. `pnpm doctor:changed` (`--scope lines`) on pre-push and in CI; `pnpm doctor:full` for cleanup passes. Start blocking on errors only; add `--blocking warning` once the noise is known. |
| `husky` + `lint-staged` | Git hooks. |
| `@commitlint/cli` + `config-conventional`, `cz.yaml` | Conventional Commits, header ≤ 100. |
| `validate-branch-name` | `<type>/<slug>` branches. |
| Node scripts `scripts/lint-changed.mjs`, `scripts/lint-ratchet.mjs` | The two-tier changed-lines gate and the per-rule baseline ratchet. |

Testing: Vitest for `domain/` and `shared/lib/` (pure modules are trivially testable because the guards keep React out of them) and Playwright for flows.
