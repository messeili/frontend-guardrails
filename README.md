# frontend-guardrails

An agent skill that sets up a React + Vite + TypeScript frontend, and the guardrails that keep it clean, in a new repo or an existing one.

Rules alone are suggestions. Here every rule in `AGENTS.md` names the check that enforces it, and the same check runs after each agent edit, on commit, on push and in CI. Old code never blocks you (a per-rule baseline that can only go down); new and touched code always has to be clean.

**Stack:** React 19, Vite, TypeScript, Tailwind v4, shadcn/ui, TanStack Query, **Orval** (generates React Query hooks and types, and optionally Zod schemas and MSW mocks, from your backend's OpenAPI/Swagger docs), **nuqs** (type-safe URL state for filters, pagination, tabs), React Hook Form + Zod, i18next.

## File structure

A layered, feature-first layout (Bulletproof React's feature folders, Feature-Sliced Design's one-way layers, a framework-free domain core):

```
src/
  app/              router, providers, error boundary
  pages/            route screens: compose features, no data, no rules
  features/<x>/
    domain/         business rules: pure TypeScript, no React, no UI
    api/            endpoint hooks
    hooks/          glue: query + URL state + form + domain
    ui/             render only
    index.ts        public API
  domain/<entity>/  rules shared by features
  shared/
    ui/             business-agnostic design system (primitives/ = shadcn)
    api/ lib/ i18n/ config/ types/
```

Imports flow one way, `app > pages > features > domain > shared`, and lint rules enforce it: business logic cannot import React, UI libraries, i18n or the API; shared UI cannot import anything business-specific and takes text and data as props; components cannot fetch. Details and a comparison with other layouts: [`references/architecture.md`](skills/frontend-guardrails/references/architecture.md).

## Install

### Any agent (Claude Code, Codex, Cursor, Copilot, Gemini CLI, OpenCode, Windsurf and more)

Uses the [`skills`](https://github.com/vercel-labs/skills) CLI (Node 22.20+):

```bash
npx skills add messeili/frontend-guardrails
```

It asks which agents to install for. Non-interactive examples:

```bash
# Claude Code, available in every project
npx skills add messeili/frontend-guardrails -g -a claude-code -y

# several agents, this project only
npx skills add messeili/frontend-guardrails -a claude-code -a codex -a cursor -y
```

Remove with `npx skills remove frontend-guardrails`.

### Claude Code plugin

In Claude Code:

```text
/plugin install frontend-guardrails --marketplace messeili/frontend-guardrails
```

Or from a shell:

```bash
claude plugin marketplace add messeili/frontend-guardrails
claude plugin install frontend-guardrails@frontend-guardrails
```

### Manually

Copy `skills/frontend-guardrails/` into your agent's skills folder (`~/.claude/skills/` for Claude Code, `.agents/skills/` for most others).

## Update

Check the [latest release](https://github.com/messeili/frontend-guardrails/releases/latest) for the version and changes.

For installations made with the skills CLI, run `npx skills update`. For the Claude Code plugin, run the following commands and restart Claude Code.

```bash
claude plugin marketplace update frontend-guardrails
claude plugin update frontend-guardrails@frontend-guardrails
```

For a manual installation, copy the release’s `skills/frontend-guardrails/` directory into your agent’s skills folder. The installed `SKILL.md` records its version under `metadata.version`.

## Use

Ask your agent, in the target repo:

```text
Use the frontend-guardrails skill. This repo is new. Apply the stack and guardrails at the strict level.
```

```text
Use the frontend-guardrails skill on this existing repo. Assess it first and tell me how strictly each rule can be applied safely.
```

In Claude Code you can also call it directly: `/frontend-guardrails`.

For an existing repo the skill measures every rule against your code first (`scripts/assess-rules.mjs`, read-only), then proposes, per rule, whether it is enforced on the whole touched file, only on changed lines, or left off, and why. Rules whose fix could change behaviour or looks are never bulk-fixed. Nothing is applied until you agree, and the setup PR changes tooling only, not app behaviour.

## Levels

Each level includes the ones below it. You choose; the skill recommends.

| Level | What you get |
| --- | --- |
| **core** | The stack and the layered file structure. `AGENTS.md` rules tied to checks. Biome and ESLint with ~35 custom rules (one-way layers, framework-free business logic, business-agnostic shared UI, feature boundaries, forms, i18n, null handling, Tailwind-only styling, RTL). A two-tier gate on changed code, a per-rule baseline (suppression comments included), knip, React Doctor, husky, commitlint, branch names, Claude Code hooks, CI. |
| **strict** | Supply-chain locks (7-day release age, build-script allow-list, Renovate, secretlint, audit), Orval Zod schemas and MSW mocks, Vitest + Testing Library with a coverage ratchet, Storybook stories run as render and accessibility tests, a check that new components have stories, locale catalogue check, stricter tsconfig, import-cycle check, bundle budget. |
| **max** | Playwright end-to-end smoke tests with axe on desktop and mobile, visual regression of every story, Lighthouse CI budgets, Sentry and route error boundaries, CODEOWNERS on guardrail files, PR size limit. |

Core and strict were verified end to end on a fresh app (Vite 8, React 19.3, TypeScript 6, React Router 8, ESLint 10, Biome 2.6, knip 6, Orval 8, Vitest 5, MSW 3, Storybook 10.6): every gate was shown to block a deliberate violation. Max is a first draft: run each check once before making it required.

## What is inside

| Path | What |
| --- | --- |
| `skills/frontend-guardrails/SKILL.md` | The playbook the agent follows. |
| `skills/frontend-guardrails/references/enforcement.md` | How rules become checks: layers, tiers, ratchet, custom ESLint rules, common leaks. A good read for any team. |
| `skills/frontend-guardrails/references/architecture.md` | The file structure, the layer rule, framework-free business logic, agnostic UI, and how it compares with Feature-Sliced Design, Bulletproof React and clean architecture. |
| `skills/frontend-guardrails/references/existing-repos.md` | Existing repos: inventory, dry-run assessment, per-rule placement, safety policy, rollout. |
| `skills/frontend-guardrails/references/stack.md` | Libraries, what each owns, provider order. |
| `skills/frontend-guardrails/references/level-strict.md`, `level-max.md` | What each higher level adds and how it is enforced. |
| `skills/frontend-guardrails/assets/templates/` | Drop-in files (configs, ESLint rules, gate scripts, hooks, CI, core `src/` modules). Project decisions are marked `ADAPT`. |
| `skills/frontend-guardrails/assets/levels/` | Extra files for strict and max. |
| `skills/frontend-guardrails/assets/examples/` | A small made-up `tasks` feature written to every rule, with tests and a story. |

## Requirements in the target repo

Node 22 or 24, pnpm 10.16+ (the strict supply-chain settings are pnpm-only; the rest works with any package manager after adapting the scripts), Git. Hooks and scripts are plain Node and run on macOS, Linux and Windows.

## Development

The custom ESLint rules, the gate and ratchet scripts, the strict-level checks and the Claude Code hooks have tests (`node:test`, ESLint's `RuleTester`, and throwaway git repos built from the templates):

```bash
pnpm install
pnpm test
```

CI runs them on Linux, macOS and Windows. A change to a rule or script comes with a test that fails without it.

## License

MIT
