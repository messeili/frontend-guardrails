# AGENTS.md

Instructions for AI coding agents (Claude Code, Cursor, Codex, Copilot, Gemini) and a quick reference for humans. Keep this file short.

<!-- ADAPT: one line on what the product is, and where it deploys. -->
<PROJECT_NAME> frontend: <one-line product description>. React 19, Vite, TypeScript, Tailwind v4, shadcn/ui, TanStack Query, React Hook Form + Zod, Zustand, nuqs, react-i18next<!-- ADAPT: languages, RTL yes/no -->. Hosted on <host> (`<staging-url>` from `develop`, `<prod-url>` from `master`).

## Requirements

Works the same on macOS, Linux and Windows.

- Node 22 or 24 (`.nvmrc` pins 24) and pnpm 10 (`corepack enable` picks up the version in `package.json`).
- Git. On Windows, Git for Windows: the husky hooks are `sh` scripts and run in its Git Bash.
- Nothing else. The lint scripts and the Claude Code hooks are plain Node; they do not need `jq`, `bash` or a global `biome` or `eslint`.
- `.gitattributes` forces LF on checkout. A Windows clone made before it existed may still have CRLF files: commit or stash your work, then run `git rm -rq --cached .` and `git reset --hard` once.

## Commands

```bash
pnpm install
pnpm dev
pnpm type-check          # tsc --noEmit
pnpm lint                # Biome + ESLint + knip; fails only if a per-rule count goes up vs lint-baseline.json
pnpm lint:fix            # safe fixes only (format, import order, class order), then the count check
pnpm lint:changed        # two-tier gate vs the base branch (package.json guardrails.baseBranch), plus knip (CI)
pnpm knip:changed        # only the knip part of lint:changed (pre-push)
pnpm lint:ratchet        # same as pnpm lint (pre-push)
pnpm format              # biome format --write .
pnpm knip                # unused files/exports/deps
pnpm doctor:changed      # React Doctor on changed lines (pre-push, CI)
pnpm doctor:full         # full React Doctor scan and 0-100 score
pnpm generate:api        # Orval: React Query hooks + types (strict: + Zod schemas, MSW mocks) from the backend OpenAPI docs
```

Verify with `pnpm type-check` and `pnpm lint`<!-- ADAPT: and `pnpm test` once Vitest is added -->.

## Tooling contract

- **Biome** owns formatting (no semicolons, single quotes, 80 cols), import order, Tailwind class order, core JS/TS, a11y and complexity rules. Config: `biome.json`.
- **ESLint** owns React semantics and type-aware checks: `react-hooks` v7 (React Compiler rules), `react-you-might-not-need-an-effect`, TanStack Query, i18n literal strings, Tailwind class checks (`eslint-plugin-better-tailwindcss`, theme read from `src/index.css`), type-aware `@typescript-eslint` rules on `src/**` (`projectService`, see Null handling and Unions and enums) and the project guards in `eslint/project-guards.js` (null and union guards in `eslint/guards/`). Config: `eslint.config.js`.
- Editors show every rule: VS Code uses `.vscode/settings.json` (ESLint flat config, Biome as formatter; install the recommended extensions). JetBrains: Settings > ESLint > Automatic configuration, and the Biome plugin with "Use Biome as formatter".
- Two tiers. Severity is the tier, and `scripts/lint-changed.mjs` gates both (lint-staged on commit, `pnpm lint:changed` in CI, the Claude edit hook per file):
  - **Tier 1, touch it, clean it** (`error`, red): every rule not in tier 2. That covers the project guards, `better-tailwindcss/*`, `react-hooks/*`, `react-you-might-not-need-an-effect/*`, TanStack Query, `i18next`, `no-warning-comments`, Biome's correctness, a11y, style, suspicious and security rules (`noHexColors`, `useLogicalProperties`, `noImportantStyles`, `noNonNullAssertion`, `noExplicitAny`, `noNestedTernary`, ...), and Biome formatting and import order. If you touch a file, any tier-1 finding anywhere in it blocks.
  - **Tier 2, don't make it worse** (`warn`, yellow): size and structure rules `project/one-component-per-file`, `project/max-use-state`, `project/max-component-props` and Biome `noExcessiveLinesPerFile`, `noExcessiveLinesPerFunction`, `noExcessiveCognitiveComplexity`, plus migration rules (in brownfield repos, rules with many existing findings): `project/component-imports`, `project/semantic-i18n-key` (tier 1 once existing keys are migrated) and the null-handling rules `@typescript-eslint/strict-boolean-expressions`, `@typescript-eslint/prefer-nullish-coalescing`, `project/no-literal-fallback`, `project/no-null-checks-in-components`. Only findings on lines you add or change block.
  - **New files** (added in the diff, or untracked when the hook checks them): every finding of both tiers blocks.
  - **Legacy exemptions**: `LEGACY_CHANGED_LINES_ONLY` in `scripts/lint-changed.mjs` lists the worst legacy files (with date and reason). For them tier 1 is gated on changed lines only. Their rules stay `error`, so the editor still shows them. Remove an entry when you refactor the file. Adding one needs reviewer approval.
- Suppression comments (`eslint-disable`, `biome-ignore`, `@ts-ignore`/`@ts-expect-error`) are counted in the same baseline as `suppressions:*`, so their number can only go down.
- Whole-repo runs never fail on old violations: `pnpm lint` (`scripts/lint-ratchet.mjs`, also pre-push) counts findings per rule and fails only if a count goes up vs `lint-baseline.json`. After fixing findings, lock the lower counts in with `pnpm lint:ratchet:update`. Never raise the baseline to get a new finding through.
- A new rule goes in tier 1 unless it is a size/complexity rule. Do not reformat or "clean up" untouched files in a feature PR: it buries the real change in the diff, conflicts with other open branches and rewrites `git blame`. Repo-wide formatting is its own commit (hash in `.git-blame-ignore-revs`). The files you touch you leave clean.
- **Knip** finds unused files, exports, types, duplicate exports and dependencies (`knip.config.ts`). It has no per-file mode and scans the whole project, so it never runs per commit (not in lint-staged, not in the Claude edit hook). It runs in `pnpm lint:ratchet` (counts per issue type as `knip:<type>` in `lint-baseline.json`), in `pnpm knip:changed` (both pre-push) and in `pnpm lint:changed` (`--base` mode, CI). The rule: no new unused files, exports or deps. A new or changed file that nothing imports fails, an unused export/type/duplicate on a line you added or changed fails, and an unused or unlisted dependency count above the baseline fails. `--no-knip` skips it in `lint:changed`.
- **Never silence lint.** No `biome-ignore`, `eslint-disable` (line, next-line or file), `@ts-ignore` / `@ts-expect-error`, rule overrides, severity downgrades, new `LEGACY_CHANGED_LINES_ONLY` entries or baseline raises to get code through. When a check reports an error, apply the full fix; when the fix is structural, refactor with behaviour preserved and verified before and after (tests, or a manual check of the screen). If no correct fix exists, stop and ask; do not suppress.
- **Every touched file ends clean on tier 1** (and format, type-check, knip); tier-2 rules count on the lines you changed. Cleaning more of a file is welcome, except behaviour-risk findings (truthiness, defaults, null handling, hooks and effects), which are fixed only with a test or a manual check of that behaviour. Then run `pnpm lint:ratchet:update` so lower counts are locked in (it refuses to raise any count) and commit `lint-baseline.json`. On a merge conflict in it, take the base branch's file and run the update again.
- Generated code (`src/shared/api/generated`, rewritten by `pnpm generate:api`) and shadcn primitives (`src/shared/ui/primitives`, updated by the shadcn CLI) are not linted: a fix there is lost on the next regeneration or update. Biome still formats the primitives; generated code is skipped entirely. Never hand-edit generated code.
- `.claude/skills` and `.claude/settings.local.json` are excluded from Biome (skill text is written for agents; local settings are personal); `.claude/hooks` is code and is linted. Claude Code hooks are Node scripts in `.claude/hooks/`, called in exec form from `.claude/settings.json`, so they need no shell: `lint-edited-file` (PostToolUse, formats the edited file and applies the two-tier gate to it vs HEAD), `block-custom-css` (PreToolUse, blocks new stylesheets) and `block-ai-attribution` (PreToolUse on Bash).

## Git conventions (enforced by hooks)

- Branch: `<type>/<short-description>`, types `feat fix hotfix chore refactor docs style perf test ci build release`. Example: `fix/<TICKET>-123-short-name`.
- Commit: Conventional Commits, header under 100 chars. Example: `fix(tasks): keep the due date when the status changes`.
- PR title: same format as the commit header. The host may pre-fill it from the branch; rewrite it to the conventional form before opening.
- Base branch is `develop`. `master` is production.
- No AI attribution anywhere in git: no `Co-Authored-By` for an AI, no "Generated with ...", no `Claude-Session` or session links, no robot emoji, in commit messages, PR titles or PR descriptions. Write the message as the author.
- Never commit on `develop`, `master` or `main` (blocked by `.husky/pre-commit`); branch first and open a PR.
- Do not bypass hooks (`--no-verify`). CI runs the same checks.

## Code rules

- Components under ~150 lines. Split subcomponents into the feature folder, move logic into hooks under `features/<domain>/hooks/`.
- No nested ternaries in JSX. Use early returns or `src/shared/ui/page-states/`.
- No `useEffect` to copy props or query data into state, to fetch data, or to call `form.reset(data)`. Derive during render, use `useQuery`, use `useForm({ values })` or a `key` remount.
- Shareable UI state (filters, pagination, tabs, wizard steps) goes in the URL via `nuqs`, never `useSearchParams` plus `useState`.
- Server state in React Query. Zustand only for global or cross-step client state.
- Every user-facing string goes through `t()`. Add keys to every file in `src/shared/i18n/locales/`.
- `t` never leaves the component: no `fn(t)`, `fn({ t })`, `<Child t={t} />`, `i18n.t` as an argument, or `TFunction` params/props. Helpers and zod schemas return the key (and params); the component, or `<FormError>`, translates it. (`project/no-t-argument`)
- RTL: logical Tailwind classes only (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`). Support light and dark themes.
- Roles and user types: use the generated enums and the predicates in `src/shared/lib/permissions.ts`. No raw strings, no inline role arrays. (`project/no-raw-role-strings`)
- Read env through `env` from `@/shared/config/env`, not `import.meta.env`. (`project/no-import-meta-env`) Web storage goes through one helper module. (`project/no-direct-web-storage`)
<!-- ADAPT: domain invariants with a single source of truth, e.g. one rounding helper for amounts. Never re-derive a value the API already returns. -->
- Every view handles loading, empty and error states.
- No `any` without a reason. No `console` in app code. Unused vars are errors (prefix `_` to ignore).
- Imports inside `src` use the `@/` alias, never `./` or `../`. (`project/no-relative-imports`, autofix with `eslint --fix`)
- Every `if`/`else`/loop body has braces, including one-line returns. (Biome `useBlockStatements`, autofix with `biome lint --write --unsafe`)
- Comments: one line, two at most. Short, descriptive and straight to the point. Say why, not what the code already shows.

### Architecture (layers, framework-free business logic, agnostic UI)

Layout and reasoning: the skill's `references/architecture.md`. In short:

```
src/
  main.tsx, index.css   entry and the only stylesheet (app layer)
  app/                  router, providers, error boundary, app-wide init
  pages/                route screens: compose features; no data, no rules
  features/<x>/
    domain/             business rules, pure TypeScript
    api/                endpoint hooks for this feature
    hooks/              glue: query + URL state + form + domain
    ui/                 render only
    url-state.ts        nuqs parsers
    index.ts            public API
  domain/<entity>/      rules shared by several features
  shared/
    ui/                 business-agnostic design system (primitives/ = shadcn)
    api/ lib/ i18n/ config/ types/
```

- Layers import downward only: `app > pages > features > domain > shared`. A file never imports from a layer above it. (`project/layer-boundaries`, layers listed in `LAYERS` in `eslint.config.js`)
- Features import each other only through the other feature's `index.ts` (`@/features/x`), never a deep path. A rule two features need moves down to `src/domain/`; a component two features need moves down to `src/shared/ui/` (made agnostic). (`project/feature-public-api`)
- Business logic (`features/<x>/domain/`, `src/domain/`, `shared/lib/`, `shared/types/`) is framework-free TypeScript: no React, no UI library (shadcn, Base UI, Radix, lucide, cva, cn), no i18n, routing, nuqs, TanStack Query, Zustand, axios or react-hook-form, and never the feature's `hooks/` or `ui/`. From the API layer it takes types only. It maps DTOs to view models, holds predicates (`canEditTask(task)`), calculations, Zod schemas with key messages, label-key maps and request mappers, and returns keys, never translated text. (`project/pure-module-imports`)
- Hooks are glue: they wire Query, Zustand (with a selector), nuqs, RHF and i18n to the domain and return plain values. They never import components, pages or the app shell. (`project/hook-imports`)
- Feature UI and pages render only: JSX, local UI state, `useTranslation`, the feature's hooks and `shared/ui`. No API layer at runtime (types are fine), no TanStack Query, stores, axios or permission predicates. A business condition in a component is a domain function call, not inline logic. (`project/component-imports`, tier 2 in brownfield repos; inline logic: review)
- Shared UI (`src/shared/ui/`) is business-agnostic: it takes data, text and callbacks as props and imports nothing from features, pages, app, domain, `shared/api`, `shared/i18n`, `shared/config`, nor i18n, routing, nuqs, Query, stores or RHF (type imports included). It could move to another product unchanged. (`project/ui-agnostic-imports`)
- The restricted-import rules match the relative form (`../api/x`) too.

### i18n keys

- Keys are semantic dot paths: `<namespace>.<area>.<leaf>`, 2 to 4 camelCase segments. Namespace is the feature (`tasks`, `projects`, `settings`) or `common`; area is the screen or widget; leaf says what the text is, not what it says (`tasks.form.titleRequired`, `common.actions.save`, `tasks.status.done`). (`project/semantic-i18n-key` on literal keys in `t()`, `i18n.t()` and `i18nKey`; tier 2 until the codemod, then tier 1)
- Plurals and context follow i18next: `_one`/`_other` suffixes in the JSON (`tasks.list.count_one`) and `t('tasks.list.count', { count })` in code; context `_male`/`_female` with `{ context }`. The key you write in code is the base key.
- Enum labels: a `Record<Enum, key>` map in `domain/` (`taskStatusLabelKey`), never string concatenation into a key.
- Keys never contain `:`. Add every key to every locale file (`en.json`, `<other>.json`).
- Typed keys (`CustomTypeOptions` in `src/shared/i18n/i18next.d.ts`) make an unknown literal key a TS error. Greenfield: turn on from day one. Brownfield: after the key codemod.

### Translation usage

- `t` never leaves the component or hook: no `fn(t)`, `fn({ t })`, `<Child t={t} />`, `TFunction` params. (`project/no-t-argument`)
- Helpers return `{ key, values }` (or a key) for dynamic text; the component calls `t(key, values)`. A helper that only wraps one `t()` call is a constant key instead.
- `i18n.t` only in non-React glue: hooks, API interceptors, toast helpers. Never in `domain/` or `utils/` (`project/pure-module-imports` blocks the import there).
- `<FormError>` (`src/shared/i18n/form-error.tsx`) translates the key a Zod schema produced; do not translate validation messages anywhere else.

### Forms (React Hook Form + Zod)

- Schema: one static `z.object(...)` per form at module level in `domain/`, exported with `type XFormValues = z.infer<typeof xSchema>` (`z.input<...>` when the schema transforms). Variants are separate static schemas or `.extend()`/`.pick()` of the base, chosen by the hook; never a factory called in render and never built with `t`. (`project/static-zod-schema` flags `z.*` builders and `getXSchema()`/`createXSchema()` calls inside a component or hook)
- Messages are translation keys: `z.string().min(1, 'tasks.form.titleRequired')`, `{ message: 'tasks.form.titleTooLong' }`. `<FormError>` calls `t(key)`. (`project/no-t-in-schema`)
- `useForm` always has `resolver: zodResolver(schema)` and `defaultValues` (or `values`) covering every field, so inputs never switch from uncontrolled to controlled and `isDirty`/`reset` work. Prefer `mode: 'onTouched'` when unsure. (`project/use-form-resolver`, `project/use-form-default-values`)
- Validation only through the resolver: `form.trigger()`, `formState`, `getFieldState()`. No hand-rolled checks or merged error objects next to the resolver; no built-in `register` rules (`required`, `min`) once a resolver is set, RHF ignores them.
- Server data goes in `useForm({ values, resetOptions: { keepDirtyValues: true } })` or a `key` remount, not `useEffect` + `form.reset(data)`. Cross-step or store sync uses `form.subscribe({ formState: { values: true }, callback })` from an effect that returns the unsubscribe, or the `watch(callback)` form, never `useEffect` + `setValue`. (`project/no-form-sync-effect`, `react-you-might-not-need-an-effect/*`)
- Rendering: RHF `Controller` (or `useController`) + shadcn `Field`/`FieldLabel`/`FieldGroup`, with `data-invalid` and `aria-invalid` from `fieldState`, and `<FormError error={fieldState.error} />` under the input. One binding per field: `Controller`/`useController`, or `register`, never both. Reads: `useWatch({ control, name })` in the child that needs the value, not `watch()` at the form root for everything.
- Nested forms share state with `FormProvider` + `useFormContext()`; do not pass `form` down as a prop through 3+ levels.
- Submit: `handleSubmit(onValid)` only. Map the validated values to the DTO in `domain/` (`toCreateTaskRequest(values)`), call the mutation from the hook, never from the component.

### API calls and data fetching (TanStack Query)

Where requests live:

- `src/shared/api/generated`: Orval output, one hook per operation plus `get…QueryKey(params)` and `get…QueryOptions(params, options)`. Never hand-edited; `pnpm generate:api`.
- `features/<x>/api`: endpoints missing from the spec, in the generated style: `httpClient`, exported `get…QueryKey`, `queryOptions()` object and `use…` hook. `src/shared/api/http-client.ts` is the only Axios instance (ADAPT to the backend session contract: bearer auth and 401 refresh, cookie credentials, or public transport; send `Accept-Language` where supported); `query-client.ts` is the QueryClient (global mutation error toast, opt out with `meta: { skipGlobalErrorHandler: true }`).
- `features/<x>/hooks/` (or `features/<x>/api/` for a feature-only endpoint): the only callers of generated and manual hooks. A feature hook wraps the query or mutation, maps DTO to view model with `select` or a `domain/` mapper, owns `enabled`, invalidation and the success toast (`t(key)` here, never in `domain/`), and returns plain values and callbacks.
- Components never call `useQuery`/`useMutation`/`useQueryClient` or import the API layer at runtime. (`project/component-imports`)

Rules:

- No `axios` or `@/shared/api/http-client` import outside the API layer (types such as `AxiosError` are fine), no `fetch()` in features, pages and shared UI, no requests from `useEffect`. (`project/http-client-imports`, `project/no-fetch`)
- Keys start with the endpoint path and come from the helper that owns the endpoint: `getListTasksQueryKey(params)`, the `queryOptions()` of a manual hook, or `invalidateQueriesByEndpoint(queryClient, '/api/orders')`. No `queryKey: ['/api/...']` or `setQueryData(['...'])` typed out in features. Everything the `queryFn` reads is part of the key. (`project/query-key-helpers`; `@tanstack/query/exhaustive-deps`)
- Key and `queryFn` are declared together with `queryOptions()` so `useQuery`, `prefetchQuery` and `setQueryData` share one typed definition. (`@tanstack/query/prefer-query-options`; the rest of the plugin's recommended set is on: `no-rest-destructuring`, `stable-query-client`, `no-unstable-deps`, `no-void-query-fn`, `infinite-query-property-order`, `mutation-property-order`)
- Server state stays in the cache: never copy query data into `useState` or Zustand; derive in render or in `select` (a module-level function, so the reference is stable). (`react-you-might-not-need-an-effect/*`, `react-hooks/set-state-in-effect`)
- Dependent or optional queries use `enabled` (or `skipToken`), never a conditional hook call. (`react-hooks/rules-of-hooks`)
- Status: check `data` first, then `error`, then `isPending`, so a failed background refetch does not replace stale data with an error screen. Render the states with `src/shared/ui/page-states/`. (review)
- Mutations: invalidate in the hook's `useMutation` `onSuccess` (return the `invalidateQueries` promise so `isPending` covers the refetch) or `setQueryData` when the response is the full entity; UI work (toast, navigate) in the `mutate` callbacks or the hook. No refetch chains, no optimistic updates unless the action is a toggle that rarely fails. Pass one variables object. (review)
- Prefetch (`prefetchQuery`, `ensureQueryData`) only where a measured wait justifies it, from the hook or route loader. (review)

### Null handling

Empty values are resolved once, where data enters the app, so the rest of the code reads complete values.

- DTO fields are optional because the spec marks few fields required. A `domain/` mapper turns the DTO into a view model and decides every empty case there: a named default, an explicit missing state, or a discriminated union (below). Components render the view model as is: no `!= null`, `=== undefined` or `??` in components. (`project/no-null-checks-in-components`, tier 2)
- No made-up values for missing data: no `?? 0`, `|| ''`, `?? '-'`, `?? 'en'` outside `domain/` and the API layer. A wrong 0 or a made-up label on screen is a bug, not a fallback. (`project/no-literal-fallback`, tier 2)
- One empty value: `undefined`. Converting between null and undefined (`?? undefined`, `?? null`, `|| null`) happens only at the boundary, the API layer and `domain/` mappers (JSON bodies that clear a field, query results). `str || undefined` (empty string to no value) is fine. (`project/no-nullish-conversion`)
- No checks the types already rule out: no `?.`, `??` or `if (x)` on a value that cannot be empty. Review only for now: `@typescript-eslint/no-unnecessary-condition` stays off until `noUncheckedIndexedAccess` is on and responses are parsed with zod, because today it calls guards like `items[0]?.id` unnecessary.
- Numbers are compared explicitly (`count > 0`, `id !== undefined`), never used as conditions: `0` is falsy and `{count && <X />}` renders `0`. `if (str)` for an empty string is fine. Defaults use `??`, not `||`, except for strings where `''` means missing. (`@typescript-eslint/strict-boolean-expressions`, `@typescript-eslint/prefer-nullish-coalescing`, tier 2)
- No type assertions to get past the checker: no `as { ... }` on object literals, no assertion that does not change the type. Narrow with a type guard (`isAxiosError`) instead. (`@typescript-eslint/consistent-type-assertions`, `@typescript-eslint/no-unnecessary-type-assertion`)

### Unions and enums

- Variants are discriminated unions with a literal tag shared by every member (`{ kind: 'scheduled'; dueDate } | { kind: 'unscheduled' }`), not one object with several optional fields. (`project/union-requires-discriminant` for object-literal unions; a bag of optional fields is review only)
- Narrow by the tag, not by shape: no `'key' in value` outside a type guard `(v): v is X`. (`project/no-in-narrowing`)
- Branch on a union or enum with a `switch`, every member handled. A `default` does not count as handling the rest: list the members, and end with `default: return assertNever(value, fallback)` (`src/shared/lib/assert-never.ts`) so a new member fails tsc. (`@typescript-eslint/switch-exhaustiveness-check` with `considerDefaultExhaustiveForUnions: false`)
- No if/else or ternary chains comparing one value to three or more literals: use the switch or a map. Two branches and `typeof` checks are fine. (`project/prefer-switch-or-map`)
- Fixed lookup maps are keyed by the union: `Record<Status, Key>` (or `satisfies Record<Status, Key>`), `Partial<Record<…>>` when keys are left out on purpose; never `Record<string, …>`, so a new member fails tsc. A dictionary filled at runtime (`const byId: Record<string, Item> = {}`) is fine. (`project/record-key-must-be-union`)

### Components

- One component per file, colocated under the feature. No components defined inside components. Pure helpers go in `utils/` with a JSDoc line. Aim for ~150 lines per component. (`project/one-component-per-file`, icon sets `*-icons.tsx` exempt; `react-hooks/static-components`; Biome `noExcessiveLinesPerFunction` 150 and `noExcessiveLinesPerFile` 250 non-blank lines)
- State: keep the minimum source of truth and derive the rest during render. Never sync derived state with `useEffect`. Group related UI state in `useReducer` or a custom hook. (`react-you-might-not-need-an-effect/*`, `react-hooks/set-state-in-effect`, `project/max-use-state` at more than 4 `useState` in one function)
- Shareable UI state (tabs, open sections, filters, pagination) goes in the URL via `nuqs`. Server state in React Query. (Biome `noRestrictedImports` on `useSearchParams`; otherwise review only)
- Zustand only for cross-step or global state, always read through a selector, never the whole store. (`project/zustand-selector-required`)
- Effects only for real side effects (subscriptions, DOM, analytics). (`react-you-might-not-need-an-effect/*`)
- Props: no long prop lists. Pass the domain object plus a small options object, or compose with `children`/slots. No prop drilling through 3+ levels. (`project/max-component-props` at more than 8 props, counted from the destructured props or a props type declared in the same file, including `React.FC<Props>`; imported prop types are not counted. Drilling is review only)
- Variant styling through a typed `cva` or a typed config map, not chains of conditional class strings or nested ternaries. (Biome `noNestedTernary`; the rest is review only)
- Comments: no comments that restate the code, no commented-out code, no stale TODOs. Keep "why" comments and JSDoc on utilities. (`no-warning-comments` flags every TODO/FIXME/XXX/HACK. Track follow-up work in the issue tracker, not in a code comment. Commented-out code is review only)
- Types: no `any`, avoid non-null assertions. (Biome `noExplicitAny`, `noNonNullAssertion`)
- A11y: interactive elements are real `button`s or links with accessible names. Use shadcn primitives for tabs, accordions and dialogs. (Biome a11y group: `useKeyWithClickEvents`, `noStaticElementInteractions`, `useSemanticElements`, `useButtonType`; primitives are review only)

### Styling (Tailwind only)

These rules are tier 1 (see Tooling contract); `.claude/hooks/block-custom-css.mjs` blocks new stylesheets outright.

- Tailwind utilities in `className` only. Variants with `cn()` / `cva`; shadcn primitives first. Logical direction classes, `dark:` variants for dark mode. (`project/no-physical-direction-classes`)
- No custom CSS classes. Every class must be one Tailwind generates from `src/index.css`. A shared helper Tailwind cannot express goes in `src/index.css` as `@utility`. (`better-tailwindcss/no-unknown-classes`; intentional exceptions are allow-listed in `eslint.config.js` with a reason)
- No new `.css` files and no `.css` imports. `src/index.css` is the only stylesheet, imported once in `src/main.tsx`. (`project/no-css-file-imports`; hook `.claude/hooks/block-custom-css.mjs` blocks creating one, including `.scss`/`.less`/`.pcss`/`.styl`, in any checkout's `src/`. Legacy stylesheets listed in the hook may be edited or deleted, never added to.)
- No Tailwind palette colors (`text-red-600`, `bg-gray-100`); status colors use `success` / `warning` / `info` / `destructive` tokens. (`better-tailwindcss/no-restricted-classes`)
- No hard-coded colors (hex, `rgb()`, `hsl()`, `oklch()`, `color-mix()`) in TS/TSX, `className` or CSS. Use theme tokens (`bg-primary`, `text-muted-foreground`, `var(--chart-1)`, `oklch(from var(--chart-1) l c h / 0.1)`). (`project/no-hardcoded-colors`, `better-tailwindcss/no-restricted-classes`, Biome `noHexColors` (CSS); the hook blocks colors added to `src/index.css` outside `:root` / `.dark` / `@theme`. Brand logos in `src/shared/ui/icons` are exempt.)
- No inline `style` props. Pass dynamic values as CSS custom properties consumed by Tailwind (`style={{ '--w': x }}` + `w-(--w)`). A third-party component that seems to need a style prop (charts, virtualizers) goes through its `className` / CSS-variable API or a small wrapper; if none works, stop and ask. Never add a disable comment. (`project/no-inline-styles`)
- New tokens or custom properties go only in the `src/index.css` theme (`:root`, `.dark`, `@theme inline`). No per-feature `--x-*` variables. (review only)
- No `!important` and no `!` modifier. Fix the conflict with `cn()` or a variant. (`better-tailwindcss/no-restricted-classes`, Biome `noImportantStyles`)
- No arbitrary font sizes or weights (`text-[10.5px]`, `font-[790]`). Use the type scale. (`better-tailwindcss/no-restricted-classes`)
- No `.dark .x` overrides and no physical `left`/`right` in CSS. (`dark:` variants; Biome `useLogicalProperties`)
- No duplicate or conflicting classes in one list. (`better-tailwindcss/no-duplicate-classes`, `no-conflicting-classes`)

<!-- level:strict — delete from here to /level:strict when the repo uses the core level -->
## Testing (Vitest, Testing Library, MSW)

- Every `domain/` and `utils/` function has a unit test next to it (`x.test.ts`). Coverage on `domain/`, `utils/` and `features/<x>/api` may only rise (`vitest` thresholds with `autoUpdate`; `pnpm test:coverage` in CI).
- Components are tested through what the user sees: `screen.getByRole` / `findByText`, `userEvent`, never implementation details or snapshots of markup. Render with `renderWithProviders` (`src/test/render.tsx`), which supplies the query client and nuqs URL state.
- The network is mocked only with MSW. Shared default handlers live in `src/test/msw/handlers.ts` (Orval-generated); a test overrides with `server.use(...)`. Unmocked requests fail the test (`onUnhandledFrame: 'error'`). No `vi.mock` of the API layer or axios.
- Test data, loading, empty and error for every list or detail view.
- Pre-push runs `pnpm test:changed`; CI runs the full suite.

## Stories (Storybook)

- Every component in `src/shared/ui/` (ADAPT) ships with `x.stories.tsx` next to it: default, loading, empty, error, long text and RTL where they apply. (`scripts/check-stories.mjs`, pre-push and CI)
- Stories render in light and dark and fail on accessibility violations (`a11y.test: 'error'`, `pnpm test:stories` in CI). Fix the component; never turn the check off per story.
- Stories get data from MSW handlers (`parameters.msw`), never from a real API.

## API contract (Orval)

- `pnpm generate:api` emits React Query hooks, types, Zod schemas (`src/shared/api/generated/zod`) and MSW mocks from the backend's OpenAPI docs. Regenerate after every backend contract change, in its own commit.
- `domain/` mappers parse responses with the generated Zod schema before mapping, so a contract break fails at the boundary. (review until every mapper parses; then `@typescript-eslint/no-unnecessary-condition` turns on)

## i18n catalogue

- Every locale has exactly the reference locale's keys and no empty values; every literal key in code exists. (`scripts/check-locales.mjs`, pre-push and CI)

## Dependencies

- New versions install only after 7 days (`minimumReleaseAge`); only allow-listed packages run install scripts (`strictDepBuilds`). Adding to either list needs a reason in the PR.
- No secrets in the repo (`secretlint` on commit and in CI). No `pnpm audit` high/critical in production deps (CI).
- Bundle stays under `.size-limit.json` (`pnpm size` in CI). A raised limit needs a reason in the PR.
- No import cycles (`pnpm cycles`, dependency-cruiser, CI).
<!-- /level:strict -->

<!-- level:max — delete from here to /level:max unless the repo uses the max level -->
## End-to-end and visual

- Each critical flow has a Playwright spec in `e2e/` that ends with an axe scan (WCAG 2.2 AA); the suite runs on desktop and mobile against a mock-mode production build. (`pnpm test:e2e`, CI)
- Every story has a committed screenshot in light and dark (`pnpm test:visual`, CI). Update baselines only in the CI Playwright image and review the diff images in the PR.
- Lighthouse budgets (`lighthouserc.json`): performance ≥ 0.9, accessibility ≥ 0.95, LCP ≤ 2.5 s, CLS ≤ 0.1. (`pnpm lhci`, CI)

## Errors and review

- Every route has `errorElement: <RouteErrorBoundary />`; errors reach monitoring without PII. (review)
- PRs stay under 400 changed lines; over 1000 fails (`pnpm pr:size`). Guardrail files need a CODEOWNERS review.
<!-- /level:max -->

## Domain notes

<!-- ADAPT: business rules the code must respect (statuses, roles, money, workflows), written by the team or taken from the product docs. The backend is the source of truth; note only what UI work gets wrong. -->

## Where things are

- `src/app/router.tsx` holds the route tree (`createBrowserRouter`); each route renders a page; access is enforced by guard routes such as `ProtectedRoute` and `RoleRoute`. <!-- ADAPT: list the guards -->
- `src/features/<x>/` self-contained features, public API in `index.ts`.
- `src/shared/api/generated` Orval output (never hand-edited); `src/shared/api/{http-client,query-client,session}.ts` the HTTP client, query client and optional per-tab bearer token storage.
- `src/shared/ui/primitives` shadcn components (vendored); `src/shared/ui/page-states` loading / error / empty renderers.
- `src/shared/i18n` i18next setup, locale files, `FormError`.
<!-- ADAPT: feature-specific patterns that span files (wizards, scoped providers). -->
