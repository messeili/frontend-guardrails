# Reference code

A small, made-up `tasks` feature written to every rule in `templates/AGENTS.md`. Copy the shape, not the domain. Paths mirror `src/`.

| File | Shows |
| --- | --- |
| `infra/http-client.ts` | The one Axios instance: base URL from `env`, bearer token, `Accept-Language`, 401 refresh shared by concurrent requests. Orval's `mutator` points here. |
| `api/manual/tasks.ts` | Hand-written endpoint hooks in Orval's style: `get…QueryKey`, `…QueryOptions` via `queryOptions()`, `use…`. |
| `components/page-states/` | Shared error, empty and loading renderers (theme tokens, semantic keys). |
| `features/tasks/model/task.ts` | DTO to view model mapper (every empty value decided here), status label-key map keyed by the union, predicate. Pure TS. |
| `features/tasks/model/task-form.ts` | Static Zod schema with key messages, form values type, defaults, values to request mapper. |
| `features/tasks/url-state.ts` | nuqs parsers for filters and pagination. |
| `features/tasks/hooks/use-task-list.ts` | Query + URL state + `select` mapping; returns plain values. |
| `features/tasks/hooks/use-task-form.ts` | RHF with `zodResolver`, mutation, invalidation, success toast. |
| `features/tasks/components/*` | Render only: data first, then error, then pending; empty state; `<FormError>` translates schema keys. |
| `i18n/en.json` | The semantic keys used above. |
| `features/tasks/**/*.test.ts(x)` | Strict level: a model unit test and a component test with MSW (rows, empty, error). |
| `components/page-states/empty-state.stories.tsx` | Strict level: stories per state (default, long text, RTL); each runs as a render + a11y test. |
