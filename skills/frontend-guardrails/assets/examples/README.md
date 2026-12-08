# Reference code

A small, made-up `tasks` feature written to every rule in `templates/AGENTS.md`, laid out as in `references/architecture.md`. Copy the shape, not the domain. Paths mirror `src/`.

| File | Shows |
| --- | --- |
| `app/router.tsx` | Routes render pages; the root route has the error boundary. |
| `pages/tasks-page.tsx` | A page composes features through their public API; no data, no rules. |
| `features/tasks/index.ts` | The feature's public API: the only import path for other code. |
| `features/tasks/domain/task.ts` | Framework-free business logic: DTO to view model (every empty value decided here), status label-key map keyed by the union, list view union. |
| `features/tasks/domain/task-form.ts` | Static Zod schema with key messages, form values type, defaults, values to request mapper. |
| `features/tasks/api/tasks.ts` | Endpoint hooks in Orval's style: `get…QueryKey`, `…QueryOptions` via `queryOptions()`, `use…`. |
| `features/tasks/url-state.ts` | nuqs parsers for filters and pagination. |
| `features/tasks/hooks/use-task-list.ts` | Query + URL state + domain mapping; returns plain values. |
| `features/tasks/hooks/use-task-form.ts` | RHF with `zodResolver`, mutation, invalidation, success toast. |
| `features/tasks/ui/*` | Render only: switch on the view union; translate keys; build from shared UI. |
| `shared/ui/page-states/` | Business-agnostic error, empty and loading renderers: text and callbacks come in as props. |
| `shared/api/http-client.ts` | The one Axios instance: base URL from `env`, bearer token, `Accept-Language`, 401 refresh shared by concurrent requests. Orval's `mutator` points here. |
| `shared/i18n/locales/en.json` | The semantic keys used above. |
| `features/tasks/**/*.test.ts(x)` | Strict level: a domain unit test and component tests with MSW (rows, empty, error, form). |
| `shared/ui/page-states/empty-state.stories.tsx` | Strict level: stories per state (default, long text, RTL); each runs as a render + a11y test. |
