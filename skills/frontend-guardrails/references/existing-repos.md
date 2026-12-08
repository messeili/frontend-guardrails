# Existing repos: decide how safe it is to apply each rule

Goal: every rule ends up on, but in a placement that never blocks ongoing work and never changes what the app does. Measure first, decide with the user, apply in small PRs. Nothing here edits application code until the plan is agreed.

## 1. Inventory (read-only)

Report to the user before proposing anything:

- Package manager and lockfile, Node version, monorepo or not.
- Framework and build: Vite / Next.js / CRA / webpack; React version; TypeScript version and `strict` flags; `tsc --noEmit` error count today.
- Data layer: React Query / SWR / Redux Toolkit Query / fetch in effects; OpenAPI docs available (Orval candidate)?
- State: URL state today (`useSearchParams`, query-string), Redux / Zustand / Context.
- Styling: Tailwind version, CSS modules, styled-components, Sass; component library.
- Forms, i18n (library, locales, RTL), routing (library and major).
- Quality tooling already there: ESLint/Prettier/Biome configs, husky, commitlint, knip, tests (runner, count, coverage), Storybook, CI and which checks are required.
- Size: source files (excluding generated and vendored), contributors, open PRs. Many open PRs mean every new tier-1 rule lands in their diffs: prefer the baseline.
- Git habits: branching model (git-flow, trunk on `main`), branch names in use (`git branch -r`), commit subjects (`git log -200 --format=%s`), line endings (`git ls-files --eol | grep crlf`). The branch-name pattern, the protected-branch list and commitlint must fit what the team does today; start branch-name and commit checks on new branches only, or advisory, if most of history does not match.
- `tsc --noEmit` error count today (it decides the CI type-check, section 5).

Every library that differs from the kit's stack is a conflict. For each, offer: keep (drop the kit rules that assume the kit library, together with their checks), or migrate later as its own project. A setup PR never migrates a library.

## 2. Dry run on a throwaway branch

Use the repo's own package manager (`pnpm add -D`, `npm i -D`, `yarn add -D`). An existing lint setup (`.eslintrc*`, ESLint 8, Prettier) is a keep/migrate decision for the user before anything is copied: the dry run below replaces it only on the throwaway branch.

```bash
git switch -c chore/guardrails-assessment
pnpm add -D eslint typescript-eslint eslint-plugin-react-hooks @tanstack/eslint-plugin-query eslint-plugin-better-tailwindcss eslint-plugin-i18next eslint-plugin-react-you-might-not-need-an-effect knip
pnpm add -D -E @biomejs/biome
# copy from assets/templates: biome.json, eslint.config.js, eslint/, scripts/ (whole folder, including lib/)
pnpm exec biome migrate --write
node scripts/assess-rules.mjs --out docs/guardrails-assessment.md   # --src <folder> if the code is not in src/
```

The script is read-only. It lints every tracked file with every rule and prints, per rule: findings, files, a placement, how to clean, and whether fixing can change behaviour. It also lists legacy-list candidates, project rules that apply to no file (their folder globs do not match this repo's layout, so they check nothing), JavaScript files that get no ESLint rules, and how many recently changed files would need a full clean. It stops with an error if a tool crashes, rather than reporting a clean repo. On ~1,200 files it takes about 3 minutes.

Parse errors come first: files outside `tsconfig` (service workers, configs), other parsers, path aliases. Fix the config (include the file in a tsconfig, add an ignore for build output); never disable a rule to get past them.

## 3. Decide per rule

The script's placement follows these defaults; change the thresholds with `--small`, `--share`, `--legacy`.

| Situation | Placement | Cleaning |
| --- | --- | --- |
| No findings | tier 1 | none |
| Safe mechanical fix (format, import order and form, `@/` imports, block statements) | tier 1 | one codemod commit per tool, see section 6 |
| Behaviour or visual risk (every rule not on the script's safe lists) with findings | tier 2 (changed lines) | each site fixed with a test or a visual check, in the feature PR that touches it; tier 1 when the count is 0 |
| Safe manual rule (unused imports, `const`, type assertions, TODO comments), up to 5 files and 20 files in total | tier 1 | fixed by hand in the setup PR |
| Safe manual rule, up to 10% of files | tier 1 + baseline | each touched file is cleaned |
| Safe manual rule, more | tier 2 | codemod or per-feature cleanup |
| Size/complexity rules | tier 2 always | split code when you touch it |
| Rule assumes a library the repo does not use, or applies to no file | off, or point its globs at the repo's folders | rule and check removed together |

The risk list is an allow-list on purpose: a rule is treated as able to change behaviour or looks (truthiness, defaults, effects, keys, button types, class conflicts, colors, RTL, i18n keys) unless it is known not to. Risk rules are never bulk-fixed and never autofixed.

Check the report's "Impact on daily work": the share of recently changed files that carry tier-1 findings. Each of those must be cleaned in full the next time someone touches it. Keep it under ~20% (lower `--share`, or move rules to tier 2).

Legacy list: only for a file where any one-line change would otherwise force a rewrite of hundreds of findings. Each entry has a date and reason; the user approves each one.

Bring the user a short table: rules switched to tier 1 now, rules baselined, migration rules, rules dropped, legacy entries. Wait for a yes.

For the first setup PR, generate the baseline with the agreed configuration and review its counts alongside the assessment. CI's baseline guard recomputes the initial counts and requires an exact match. Subsequent PRs compare the package's baseline with its copy on the target branch. If adopting the TypeScript ratchet, pass `--with-tsc` to the update, lint and baseline-guard commands alike.

## 4. What to copy into an existing app

The kit's `src/` files are written for a new app. In an existing one:

| Kit file | Existing app |
| --- | --- |
| `src/main.tsx`, `src/app/router.tsx`, `query-client.ts`, `http-client.ts`, `env.ts`, `src/shared/i18n/*` | Never copied over the app's own. Point the rule's ADAPT glob or message at the app's equivalent (its HTTP client, its env module, its storage helper), or drop the rule with its AGENTS.md line. |
| `route-error-boundary.tsx`, `form-error.tsx`, `session.ts`, `assert-never.ts`, `query-invalidation.ts`, `src/shared/types/i18n.ts` | Added as new files only when the rule that points to them is kept and the app has no equivalent. |
| Folder layout | Never moved in the setup PR. Map the existing folders onto `LAYERS` in `eslint.config.js` (and the globs of the separation rules) so the rules check the repo as it is; the assessment then shows what each rule would cost. Moving folders to `references/architecture.md`'s layout is its own PR per area, mechanical (`git mv` + import rewrite), with no behaviour change. |
| tsconfig flags (`strict`, `noUncheckedIndexedAccess`, …) | Only through section 5's level table: one flag at a time, only when the error count is small. |
| `AGENTS.md` | Merged with the repo's existing docs; its rules match the agreed placement table. |

## 5. Choose the level per item

Core is always applied. Strict and max items are taken one by one, only when ready:

| Item | Apply when | Brownfield setting |
| --- | --- | --- |
| Supply chain (release age, build-script allow-list, secretlint, audit) | pnpm ≥ 10.16 for the pnpm settings; Renovate and secretlint for any manager | Run `pnpm ignored-builds` and allow-list legitimate build scripts in the same commit (`strictDepBuilds` otherwise breaks every install). Adding a package whose resolution needs a version younger than 7 days is refused: wait, or add it to `minimumReleaseAgeExclude` with a removal date. Run `secretlint` over the whole repo once; rotate anything it finds before enabling the hook. |
| Vitest + MSW + coverage ratchet | a runner exists or the team agrees to add one | thresholds = today's coverage (`autoUpdate` raises them) |
| Storybook + story check | shared components exist | `stories:check --base` only (new components need stories); `--all` gives the backlog |
| Zod response parsing | Orval in use | new and touched mappers parse; `no-unnecessary-condition` stays off until all do |
| Locale check | catalogue mostly in sync | run once; fix missing keys first or keep it report-only until clean |
| Strictest tsconfig flags | `tsc` shows few new errors per flag | turn on one flag at a time |
| Import cycles | always | `depcruise --output-type baseline` to record known cycles, then `--ignore-known` |
| Bundle budget | always | limits = current size + 10% |
| E2E, visual, Lighthouse, Sentry (max) | critical flows are known; a staging or mock mode exists | start with 1–3 flows; visual baselines from today's UI |

## 6. Safety policy for the setup PR

The setup PR changes how code is checked, not what the code does.

Allowed: config files, scripts, hooks, `AGENTS.md`/`CLAUDE.md`, `lint-baseline.json`, CI, dev dependencies, the mechanical codemod commits, fixes in up to 5 files for rules without behaviour risk.

Not allowed: runtime dependency upgrades or migrations, refactors, bulk fixes of behaviour-risk rules, changes to app config (env, routes, build output settings), deleting code that knip reports (do that in its own PR after checking each item: dynamic imports and string-based lookups fool knip).

Verify before opening the PR, and compare with the same commands on the base branch:

```bash
pnpm install --frozen-lockfile
pnpm type-check        # same or fewer errors than the base branch
pnpm test              # if a suite exists: same results
pnpm build             # succeeds; bundle size within a few % of the base branch
pnpm lint              # ratchet ok
```

Then open the app and click through the main flows once (or run the existing E2E). Report anything that differs.

Type-check in CI: if `tsc` has errors today, CI cannot run `pnpm type-check` as pass/fail. Use `pnpm lint --with-tsc` instead (TypeScript errors counted per code in the baseline, so they can only go down) until the count is 0, then switch to `pnpm type-check`. Never change tsconfig flags in the setup PR.

Pre-push cost: `pnpm lint:ratchet` lints the whole repo. If it takes more than ~2 minutes, remove it from `.husky/pre-push` and keep it in CI; pre-push keeps the changed-lines checks.

Mechanical codemods are safe for behaviour but not always for looks or tooling: import sorting can reorder CSS imports (cascade order), `@/` imports need the alias in every resolver (Vitest, Storybook, Jest), and class sorting inside `cn()` strings can change which conflicting class wins. After each codemod: build, compare the built CSS (or take screenshots of key pages), run the tests.

## 7. Rollout

1. Assessment PR or doc: the report and the agreed table.
2. Normalisation commits, before any hook is on (otherwise every touched file is fully reformatted, all its lines count as changed, and every tier-2 finding in it blocks): `git add --renormalize .` after `.gitattributes`, then one commit per formatter/codemod, each hash in `.git-blame-ignore-revs`. Announce a short merge freeze, or give open PRs the rebase recipe: merge the base, run `pnpm format`, commit.
3. Setup PR: tooling, baseline, hooks, CI (CI advisory for the first days if the team prefers, then required).
4. Team note: editor setup, how to read gate output (tier 1 vs tier 2), the never-silence rule, how to propose a legacy entry.
5. Ongoing: feature PRs clean the files they touch; `pnpm lint:ratchet:update` locks lower counts; migration rules move to tier 1 at 0; strict and max items are added as each becomes ready.

Rollback: revert the setup PR. Never ask people to use `--no-verify`.
