# Architecture: layers, business logic and agnostic UI

The kit's file structure is a layered, feature-first layout. It takes the feature folders of [Bulletproof React](https://github.com/alan2207/bulletproof-react), the one-way layer rule of [Feature-Sliced Design](https://feature-sliced.design), and the framework-free core of Clean/Hexagonal architecture. Every rule below is enforced by a lint rule, named in brackets.

## The layout

```
src/
  main.tsx              entry: mounts the app (app layer)
  index.css             the only stylesheet: Tailwind + theme tokens (app layer)
  app/                  composition root: router, providers, error boundary, app-wide init
  pages/                route screens: compose features and lay them out; no data, no rules
  features/<name>/      one user-facing capability (tasks, billing, settings)
    domain/             business rules: pure TypeScript, no React, no UI, no I/O
    api/                endpoint hooks for this feature (Orval wrappers or manual)
    hooks/              glue: query + URL state + form + domain, returns plain values
    ui/                 components that render this feature (render only)
    url-state.ts        nuqs parsers for the feature's shareable UI state
    index.ts            public API: the only file other code imports from
  domain/<entity>/      business rules shared by several features (optional)
  shared/               knows nothing about features or pages
    ui/                 design system: business-agnostic components
      primitives/       shadcn components (vendored, not linted)
    api/                http client, query client, session, Orval output (generated/)
    lib/                pure helpers (dates, numbers, assertNever)
    i18n/               i18next setup, locale files, FormError
    config/             validated env
    types/              shared types (TranslationKey)
  test/                 test setup and MSW handlers (strict level)
```

## The dependency rule

Imports go one way, top to bottom:

```
app  >  pages  >  features  >  domain  >  shared
```

A file imports from its own layer or a lower one, never a higher one [`project/layer-boundaries`]. Between features, only through the other feature's `index.ts` [`project/feature-public-api`]. When two features need the same rule, it moves down to `src/domain/`; when two features need the same component, it moves down to `src/shared/ui/` (made agnostic) or the composition moves up into a page.

Inside a feature the same direction holds: `ui → hooks → domain`, with `api` used by hooks.

| Folder | May import | May not import | Enforced by |
| --- | --- | --- | --- |
| `features/<x>/domain/`, `src/domain/`, `shared/lib/`, `shared/types/` | other domain code, `shared/lib`, `shared/types`, `zod`, types from the API layer | React, UI libraries (shadcn, Base UI, Radix, lucide, cva, cn), i18n, router, nuqs, TanStack Query, Zustand, axios, react-hook-form, the feature's `hooks/` or `ui/`, calls to the API layer | `project/pure-module-imports` |
| `features/<x>/hooks/` | the feature's `domain/` and `api/`, `shared/*`, React, Query, nuqs, RHF, i18n | the feature's `ui/`, pages, app | `project/hook-imports` |
| `features/<x>/ui/`, `pages/` | the feature's hooks, `domain` types, `shared/ui`, `shared/i18n`, React, i18n | the API layer at runtime, TanStack Query, stores, axios, permission predicates | `project/component-imports` |
| `shared/ui/` | React, UI libraries, `cn`/`cva`, `shared/ui`, `shared/lib` | features, pages, app, domain, `shared/api`, `shared/i18n`, `shared/config`, i18n, router, nuqs, Query, stores, RHF (type imports included) | `project/ui-agnostic-imports` |
| everything but the API layer | | axios, the http client, `fetch()`, hand-written query keys | `project/http-client-imports`, `project/no-fetch`, `project/query-key-helpers` |

## Business logic is framework-free

`domain/` is where the app's decisions live: mapping a DTO to a view model and resolving every empty value, predicates (`canEditTask(task)`), calculations, status-to-label-key maps, Zod schemas whose messages are translation keys, request mappers (`toCreateTaskRequest(values)`).

- It is plain TypeScript. It would run unchanged in React Native, a Vue app, a Node script or a unit test with no DOM.
- It returns translation keys, never translated text, and never imports i18n.
- It never calls the API. Hooks fetch, then pass data in.
- It is where unit tests concentrate (the strict level's coverage bar is on `domain/` and `shared/lib/`).

Components and hooks hold no rules of their own: a condition like "can this task be edited" is a domain function the component calls, not an inline `task.status !== 'DONE' && user.role === …` [review; `project/no-null-checks-in-components` and `project/prefer-switch-or-map` catch the usual leaks].

## The UI is agnostic

Two directions:

1. **Shared UI knows no business.** `shared/ui/` components take data, text and callbacks as props. No domain types, no API types, no translation calls, no routing, no app state. A `PageErrorState` takes `message` and `retryLabel`; the feature passes `t('common.errors.loadFailed')`. These components could move to another product unchanged, and their Storybook stories need no providers.
2. **Business logic knows no UI.** `domain/` code never imports React or a component library, so the UI kit can be swapped (shadcn on Base UI today, something else tomorrow) without touching a rule.

Feature UI sits between them: it knows its feature (calls its hooks, translates its keys) and builds screens out of shared UI.

## Why this layout and not another

| Layout | Fits when | Trade-off |
| --- | --- | --- |
| **This kit: layered features** | Most product apps: a team, many features, a backend with OpenAPI docs | Five layers to learn; the domain layer needs discipline (the lint rules supply it) |
| [Feature-Sliced Design](https://feature-sliced.design) | Large apps that want a published standard and its linter (Steiger) | Six layers plus slices and segments; the `widgets`/`features`/`entities` split is a frequent source of debate; bigger rename for existing repos. Map it onto `LAYERS` in `eslint.config.js` if a team prefers it. |
| [Bulletproof React](https://github.com/alan2207/bulletproof-react) feature folders | Small to mid apps | No framework-free core; business rules drift into hooks and components |
| Group by type (`components/`, `hooks/`, `utils/`) | Prototypes | Every feature is spread across the tree; nothing stops cross-imports |
| Clean / hexagonal (`domain/`, `application/`, `infrastructure/`, `presentation/` at the top) | Logic-heavy apps with several frontends | Heavy for UI work; features are spread across four trees |

## Adapting

- The layers are one ordered list, `LAYERS` in `eslint.config.js`. Rename or add layers there (for example `widgets` between pages and features for FSD) and every rule follows.
- Brownfield: map the repo's existing folders to layers in `LAYERS` first (`src/screens` as pages, `src/components` as shared…), run `scripts/assess-rules.mjs`, and move folders only in their own PRs. Layer and separation rules usually start in tier 2 there.
- Routes: one `createBrowserRouter` tree in `app/router.tsx`; each route renders a page; guards are layout routes.
- Global client state: a Zustand store belongs to the feature that owns it (`features/<x>/store.ts`), exported through its `index.ts`, read through a hook with a selector. There is no global `stores/` folder.
