---
name: frontend-guardrails
metadata:
  version: "1.2.0"
description: Audit how a frontend repository enforces its rules, or set up and improve guardrails for a React, Vite and TypeScript app. Use for read-only enforcement reviews, greenfield architecture and tooling, or measured adoption in an existing repo. Provides core, strict and max levels with lint gates, CI, accessibility checks and browser tests. For other stacks, adapt the enforcement workflow to the project's tools.
---

# Frontend guardrails

Paths below are relative to this skill's folder. `assets/templates/` mirrors a repo root; every project decision in it is marked `ADAPT` (`grep -rn ADAPT assets/templates`).

## Audit an existing setup

For a review or audit request, start with the repository as it stands. Trace each relevant written rule to its configuration, exact command, hook or CI job, and evidence that it runs on the target branch. Distinguish a local hook, a configured CI job and a host-required check. If branch protection is inaccessible, mark it unverified. Inspect existing logs or run available read-only checks where useful.

Report the highest-impact gaps first. For each, give the rule, enforcement point, evidence and smallest correction. Finish with the findings. Level selection, installation and migration planning apply when the user asks to change the repo.

## Levels

Pick one with the user before starting; each level includes the ones below it.

| Level | Adds | Cost |
| --- | --- | --- |
| **core** (default) | The layered file structure (`references/architecture.md`): one-way layers, framework-free business logic, business-agnostic shared UI. The stack: Orval (React Query hooks + types generated from the backend's OpenAPI/Swagger docs), nuqs (URL state for filters, pagination, tabs), TanStack Query, RHF + Zod, Tailwind v4 + shadcn, i18next. Guardrails: `AGENTS.md` rules each tied to a check, Biome, ESLint + `project/*` guards (layer boundaries, domain purity, agnostic UI, feature boundaries, forms, i18n, null handling, styling), two-tier changed-lines gate, per-rule ratchet incl. suppression comments, knip, React Doctor, husky, commitlint, branch names, Claude Code hooks, CI. | Minutes per push. Steps 1–7 below. |
| **strict** | Supply-chain locks (7-day release age, build-script allow-list, Renovate, secretlint, audit), Orval Zod schemas + MSW mocks, Vitest + Testing Library + coverage ratchet, Storybook stories as render + a11y tests with a story-required check, locale catalogue check, strictest tsconfig, import-cycle check, bundle budget, React Compiler. | More CI time, tests to write. `references/level-strict.md`. |
| **max** | Playwright E2E smoke + axe on desktop and mobile, visual regression of every story, Lighthouse CI budgets, Sentry + route error boundaries, CODEOWNERS on guardrail files, PR size limit. | Browser CI jobs, snapshot upkeep, a Sentry project. `references/level-max.md`. |

Greenfield default: strict. Brownfield default: core first, strict once the baseline is in and CI is green.

Read before touching the target:

1. `references/enforcement.md`: how rules become checks (layers, tiers, ratchet, custom guards, common leaks). Do not skip.
2. `references/architecture.md`: the file structure, the layer rule, framework-free business logic and agnostic UI.
3. `assets/templates/AGENTS.md`: the rules. Each names its enforcing check.
4. `references/stack.md`: libraries, versions, what each owns, provider order.
5. `assets/examples/`: a made-up `tasks` feature written to every rule (`domain/` → `hooks/` → `ui/`, a page, and agnostic shared UI). Copy the shape, not the domain.

## 0. Decide the mode

- **Greenfield**: new or empty repo. Every rule at full strength, no legacy list, empty baseline.
- **Brownfield**: existing code. Every rule ends up on, but where it lands (tier 1, tier 1 + baseline, tier 2, off) is decided per rule from measurements, so nothing blocks ongoing work and nothing changes what the app does. Do step 0b before anything else.
- **Different stack** (not React/Vite/Tailwind): take only the enforcement machinery (steps 3–6) and the git layer. Rewrite `AGENTS.md` rules for that stack and give each rule a check the same way. Do not copy React rules into a non-React repo.

Tell the user the mode, the proposed level and the target's current stack before starting. List every conflict with this stack (Next.js, CSS modules, styled-components, Redux, SWR, npm/yarn, Prettier-only) and ask, per conflict, whether to migrate or keep. Migrate nothing without a yes.

## 0b. Existing repo: assess before applying

Follow `references/existing-repos.md`: inventory the repo (read-only), dry-run every rule with `node scripts/assess-rules.mjs` on a throwaway branch, agree a per-rule placement and a per-item level with the user, then apply in small PRs under the setup-PR safety policy (no behaviour changes, no library migrations, no bulk fixes of behaviour-risk rules). Steps 1–8 then run with those decisions: `TIER_2`, the legacy list and the baseline come from the agreed table, not from the greenfield defaults.

This skill carries no business rules. Domain rules (roles, money, statuses, workflows) come from the user or the target's own docs and go in the `AGENTS.md` "Domain notes" section. Never invent them.

## 1. Stack (greenfield)

Tested on 2026-12-08 with Vite 8, React 19.3, TypeScript 6, React Router 8, ESLint 10, Biome 2.6, knip 6, Orval 8, Zod 4, nuqs 2.10, shadcn (Base UI). Re-check names when a tool's major version changes.

```bash
pnpm create vite@latest <name> -t react-compiler-ts --eslint --no-interactive   # react-ts if the compiler is not wanted
cd <name> && git init -b develop && corepack enable && corepack use pnpm@latest   # writes packageManager (CI reads it)
```

The base branch (`develop`) needs one commit before the hooks exist, or changed-lines checks have nothing to compare with: commit the untouched scaffold on `develop` (`git add -A && git commit -m "chore: scaffold"`), then `git switch -c chore/guardrails` and do the rest there. The protected-branch hook refuses later commits on `develop`.

Strict or max level: copy `assets/levels/strict/pnpm-workspace.yaml` now, before the first install, so every version is resolved under the 7-day release-age rule. Added later, it rejects the fresh versions already in the lockfile.

Then install (no version numbers: pnpm picks the newest that passes the release-age rule; Renovate pins from there):

```bash
pnpm install
pnpm add @tanstack/react-query axios nuqs react-router react-hook-form @hookform/resolvers zod i18next react-i18next i18next-browser-languagedetector tailwindcss @tailwindcss/vite tw-animate-css class-variance-authority lucide-react sonner date-fns
pnpm add -D @tanstack/react-query-devtools @tanstack/eslint-plugin-query eslint-plugin-better-tailwindcss eslint-plugin-i18next eslint-plugin-react-you-might-not-need-an-effect knip lint-staged husky @commitlint/cli @commitlint/config-conventional validate-branch-name orval
pnpm add -D -E @biomejs/biome react-doctor          # exact: new versions add rules and move the baseline
pnpm remove @eslint/js globals eslint-plugin-react-refresh   # the scaffold's ESLint config is replaced
pnpm exec biome migrate --write                     # after copying biome.json: match the installed schema
pnpm dlx shadcn@latest init -y -d                   # writes components.json and the theme in src/index.css
# with the release-age rule on, a CLI whose latest release is under 7 days old is refused:
# use `pnpm dlx shadcn@$(node <skill>/assets/levels/strict/scripts/aged-version.mjs shadcn)`
pnpm dlx shadcn@latest add button badge skeleton field input label
```

Add `@tanstack/react-table`, `zustand`, `@tanstack/react-virtual` only when the first feature needs them: knip fails unused dependencies.

Notes from the test run:
- React Router 8 ships only `react-router` (no `react-router-dom`); use the nuqs adapter of the installed major (`nuqs/adapters/react-router/v8` or `/v7`).
- shadcn's default style uses Base UI, a `cn` npm package instead of a local `lib/utils.ts` (delete that file and `clsx`/`tailwind-merge` when nothing imports them), and `Field` instead of the old `Form` component. Forms use RHF `Controller` + `Field` + the kit's `FormError`. For RTL apps pass the RTL option to `shadcn init`.
- Delete the scaffold's `src/App.*` and `src/assets/` once the router renders the first page.

Merge into the scaffold, never overwrite its files wholesale:
- `package.json`: `scripts`, `lint-staged` and `engines` from `assets/templates/package.fragment.json`.
- `tsconfig.app.json`: keep the scaffold's options and add `strict`, `noUncheckedIndexedAccess`, `noUncheckedSideEffectImports` and `"paths": { "@/*": ["./src/*"] }` (also in `tsconfig.json`). No `baseUrl` (deprecated).
- `vite.config.ts`: keep the scaffold's plugins (React Compiler preset), add `tailwindcss()` and `resolve.alias` `@` → `src`.
- `.gitignore`: append the template's lines.

Lay the app out as in `references/architecture.md` (`app / pages / features / domain / shared`; layers import downward only). After `shadcn init`, point its aliases at the shared layer in `components.json`: `"ui": "@/shared/ui/primitives"`, `"components": "@/shared/ui"`, `"lib": "@/shared/lib"`, `"hooks": "@/shared/hooks"`, and move anything it already wrote under `src/components/ui` to `src/shared/ui/primitives`.

Copy from `assets/templates/` (they are written for this layout):
- `src/main.tsx` (providers: QueryClient, `NuqsAdapter`, router, toaster, dev-only devtools), `src/app/router.tsx` (one `createBrowserRouter` tree; the root route has `errorElement: <RouteErrorBoundary />`), `src/app/route-error-boundary.tsx`.
- `src/shared/config/env.ts` + `.env.example` (one line per `VITE_*` var; copy to `.env`), `src/shared/api/{query-client,handle-server-error,query-invalidation}.ts`, `src/shared/lib/assert-never.ts` (+ tests at strict), `src/shared/types/i18n.ts` (`TranslationKey`), `src/shared/i18n/{index.ts,i18next.d.ts,form-error.tsx}` (typed keys from day one).
- Match the HTTP client to the backend's session contract. For per-tab bearer auth with rotating access and refresh tokens, copy `assets/examples/shared/api/http-client.ts` and the session helper in `assets/templates/src/shared/api/session.ts` (plus its test at strict). Adapt the exchange payload, endpoints and signed-out route. For cookie sessions use the backend's credential and CSRF conventions. Public APIs need only the transport and response handling. Keep the matching `AGENTS.md` rules and examples in sync.
- `orval.config.ts` if the backend has OpenAPI docs (Orval generates the React Query hooks and types into `src/shared/api/generated`; `pnpm generate:api`); otherwise hand-written endpoint hooks in `src/features/<x>/api/`, shaped like `assets/examples/features/tasks/api/tasks.ts`.
- Each feature exports its public API from `index.ts`, and each route renders a page from `src/pages/` (see `assets/examples/`).
- All shareable UI state (filters, pagination, tabs, wizard steps) lives in the URL through nuqs parsers in a per-feature `url-state.ts`.
- i18n catalogue in `src/shared/i18n/locales/`, seeded from `assets/examples/shared/i18n/locales/en.json`. If RTL is needed, a `LanguageProvider` sets `document.dir`.
- Theme: add `--success`, `--warning`, `--info` (and `-foreground`) to `:root`, `.dark` and `@theme inline` in `src/index.css`, so status colors have tokens (palette classes are banned).
- `src/shared/ui/page-states/` from `assets/examples/shared/ui/page-states/` (business-agnostic: text comes in as props).
- `doctor.config.json` (React Doctor: skips vendored and generated code). Scripts run React Doctor with `--no-telemetry`: by default it sends a score and crash reports to its servers. Its supply-chain check sends dependency names to Socket.dev; turn it off with `supplyChain: { enabled: false }` if that is not acceptable.

Brownfield: see step 0b. Install only what is missing, and only after the user agrees per library.

## 2. Docs

- `AGENTS.md` → repo root. Fill every `ADAPT`. Remove rules for libraries the target does not use and their checks in the same step: a rule without its check, or a check without its rule, is a bug.
- `CLAUDE.md` → repo root (thin pointer to `AGENTS.md`).
- `.cursor/rules/agents.mdc` → repo. Delete other Cursor rule files that restate or contradict `AGENTS.md`.

## 3. Lint and format

Copy `biome.json` (then `pnpm exec biome migrate --write`), `eslint.config.js`, `eslint/` (project guards), `knip.config.ts`, `.editorconfig`, `.gitattributes`, `.nvmrc`, `.vscode/`.

Adapt:
- `eslint.config.js`: `TAILWIND_UNKNOWN_ALLOWED` (start empty), `TIER_2` (greenfield: delete the migration rules so they become tier 1), the storage-helper and brand-icon overrides, the permissions module path, globs if the layout differs.
- `eslint/project-guards.js`: role / tenant enum values in `no-raw-role-strings` (delete the rule if the app has no roles).
- `biome.json`: `vcs.defaultBranch`, import-order groups for the target's `src/` folders.
- `knip.config.ts`: files that run without being imported (knip 6 detects Vite, Vitest, Storybook and Orval itself).

Tiers: `TIER_2` in `eslint.config.js` sets ESLint rules to `warn` (tier 2) and every other enabled rule to `error`, both ways. Biome rules are tier 1 unless listed in `BIOME_TIER_2` in `scripts/lint-changed.mjs`.

Brownfield: formatting and import-order codemods follow `references/existing-repos.md` section 7, step 2 (before the hooks, one commit per tool); `pnpm lint:fix` only applies those safe fixes, never lint autofixes.

## 4. Gate and ratchet

Copy `scripts/` as is. Adapt only `LEGACY_CHANGED_LINES_ONLY` in `scripts/lint-changed.mjs`: greenfield empty; brownfield takes the entries the user approved from the assessment's legacy candidates (date + reason each).

Run `pnpm lint:ratchet:update` to write `lint-baseline.json`. Greenfield must be all zeros: fix findings instead of baselining them.

## 5. Hooks

- `.husky/` (pre-commit, commit-msg, pre-push: ratchet, knip, React Doctor), `commitlint.config.js`, `.validate-branch-namerc.json`; run `pnpm prepare`.
- `.claude/settings.json` + `.claude/hooks/`. The CSS hook allows committed stylesheets and refuses new ones. The hooks import `scripts/` by relative path; keep the layout.
- Base branch: set `"guardrails": { "baseBranch": "…" }` in `package.json` (the fragment adds it); every script and the pre-push hook read it. Also edit the protected-branch list in `.husky/pre-commit`, the pattern in `.validate-branch-namerc.json`, `biome.json` `vcs.defaultBranch`, the CI branch triggers and `.cursor/rules/agents.mdc`.
- A frontend in a subfolder of the git repo works (all diffs are relative to the package); husky then needs `"prepare": "cd .. && husky <subfolder>/.husky"` and hooks that `cd` into the subfolder.

## 6. CI

`ci/bitbucket-pipelines.yml` → repo root, or `ci/github-actions.yml` → `.github/workflows/verify.yml`. Tell the user to make it a required check and to protect `develop` and `master` on the host; that cannot be done from the repo.

## 7. Verify (all must pass before reporting done)

```bash
pnpm install --frozen-lockfile
pnpm type-check
pnpm lint                 # no count above baseline
pnpm lint:changed         # vs the base branch
pnpm doctor:changed       # React Doctor, changed lines
pnpm build
```

Then prove each gate fires, on a throwaway branch, reverting after:
- `style={{ color: 'red' }}` in a component → `project/no-inline-styles`
- `import axios from 'axios'` in a component → `project/http-client-imports`
- `useEffect(() => setX(props.y), [props.y])` → `react-you-might-not-need-an-effect`
- `className='ml-2 text-red-600'` → physical direction + palette color
- commit message `update stuff` → commitlint
- a commit on `develop` → pre-commit refuses
- a Claude edit creating `src/foo.css` → hook refuses

Report which fired. A gate that did not fire is a bug: fix it before finishing.

## 8. Strict and max levels

After step 7 passes on core:
- **strict**: follow `references/level-strict.md` in order (supply chain first). Files in `assets/levels/strict/`.
- **max**: then `references/level-max.md`. Files in `assets/levels/max/`.
- Keep the `<!-- level:… -->` sections of `AGENTS.md` for the chosen level and delete the others; uncomment the matching `# strict` / `# max` CI steps and delete the rest; add the level's scripts to the `AGENTS.md` Commands block.
- Repeat step 7 with the level's own gate tests: a component without a story fails `stories:check`; a key missing from one locale fails `locales:check`; a test calling an unmocked endpoint fails; a story with an unlabeled button fails `test:stories`; (max) an image without `alt` on a critical page fails `test:e2e`.

## 9. Brownfield migration order

Never clean the repo in one PR:
1. Kit in, baseline written, CI green. No code changes.
2. Safe mechanical codemods, one PR each: `no-relative-imports` (autofix), `useBlockStatements` (Biome unsafe fix), import order.
3. Per feature, when a ticket touches it: business rules to `domain/`, data access to `hooks/`, rendering to `ui/`, shared components made agnostic, touched files fully clean, `pnpm lint:ratchet:update`.
4. Move a migration rule from tier 2 to tier 1 when its baseline count reaches 0.

## Rules while applying

- Never silence a check to get the kit in (no `eslint-disable`, `biome-ignore`, `@ts-ignore`, baseline raises). If a rule does not fit the target, remove the rule and its check together and tell the user.
- No feature changes mixed into the setup PR.
- Work on a `chore/guardrails` branch, Conventional Commits, no AI attribution, no commits on `develop` or `master`.
