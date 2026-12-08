# How the rules are enforced

The point of this setup: **a rule that only lives in a markdown file is a suggestion.** Every rule in `AGENTS.md` names the check that enforces it in brackets, e.g. `(project/no-t-argument)`. A rule with no check is marked `(review)`, so reviewers know it is on them.

This explanation works for any repo, whatever its stack.

## 1. Five layers, one gate

The same gate (`scripts/lint-changed.mjs`) runs at every layer, so the agent, the editor, the commit and CI all give the same answer.

```
 docs        AGENTS.md (committed, read by every AI tool)  +  CLAUDE.md (thin, local)
   │
 editor      VS Code / JetBrains: Biome formatter + ESLint flat config show every rule live
   │
 agent       .claude/settings.json hooks
   │           PreToolUse  Edit|Write  → block-custom-css.mjs   (new stylesheet / color literal: exit 2, edit refused)
   │           PreToolUse  Bash        → block-ai-attribution.mjs (commit/PR text with AI attribution: deny)
   │           PostToolUse Edit|Write  → lint-edited-file.mjs    (format file, run the gate on it vs HEAD, exit 2 sends findings back to the agent)
   │
 commit      .husky/pre-commit  → validate-branch-name, lint-staged (Biome format + lint-changed --staged)
             .husky/commit-msg  → commitlint
   │
 push        .husky/pre-push    → lint-ratchet (whole repo, per-rule counts vs baseline) + knip:changed + doctor (React Doctor, changed lines)
   │
 CI          type-check + lint:changed (vs the PR's base branch) + lint + baseline guard + doctor:changed + build
```

Why the agent hook matters most: an agent writes many files fast. The PostToolUse hook gives feedback on the edit it just made, while it still has the context, instead of 40 findings at commit time. Exit code 2 from a Claude Code hook puts stderr in front of the model as a blocking message; it must fix before moving on.

Other AI tools (Cursor, Codex, Copilot) do not run `.claude/` hooks. For them the guard is the husky layer plus CI, and `AGENTS.md` (the cross-tool convention file) is what they read. Keep `CLAUDE.md` thin and point it at `AGENTS.md` so there is one source of rules.

## 2. Two tiers: severity *is* the tier

| Tier | ESLint/Biome level | What blocks |
| --- | --- | --- |
| 1 "touch it, clean it" | `error` | Any finding **anywhere in a touched file** |
| 2 "don't make it worse" | `warn` | Findings on **added or changed lines** only |
| New file | either | **Every** finding of both tiers |

- Tier 2 holds size/structure rules (component length, cognitive complexity, `useState` count, prop count, one component per file) and "migration" rules that have hundreds of legacy hits (component data imports, semantic i18n keys, null handling). Tier 2 lives in one `TIER_2` set in `eslint.config.js`; `tierLevels()` raises every other `warn` (presets included) to `error`.
- A new rule goes in tier 1 unless it is a size rule. Move migration rules to tier 1 once their codemod lands.
- `LEGACY_CHANGED_LINES_ONLY` in `scripts/lint-changed.mjs`: worst legacy files, each with a date and reason, where tier 1 is gated on changed lines only. Rules stay `error`, so editors still show them. Remove an entry when the file is refactored; adding one needs reviewer approval.

The gate parses `git diff -U0` to get changed line ranges, runs Biome and ESLint as JSON on the touched files, and classifies each finding: new file / touched file (tier 1) / changed line (tier 2) / ignored. Modes: `--staged` (lint-staged and the agent hook, working tree vs HEAD), `--base <ref>` (CI, also runs knip), `--knip-only` (pre-push).

## 3. The ratchet: old debt never blocks, new debt always does

`scripts/lint-ratchet.mjs` (`pnpm lint`) counts findings per rule across the whole repo (Biome, ESLint, knip per issue type) and fails only if a count **goes up** vs `lint-baseline.json`. After cleaning files, `pnpm lint:ratchet:update` locks the lower counts in and the baseline is committed with the change. Never raise the baseline to get code through.

This is what makes the rules adoptable in a brownfield repo on day one: turn every rule on at full strength, snapshot the baseline, and from then on the number can only go down.

## 4. "Never silence lint"

No `biome-ignore`, `eslint-disable`, `@ts-ignore`/`@ts-expect-error`, rule overrides, severity downgrades, new legacy entries or baseline raises to get code through. Structural fixes are refactors (behaviour preserved, verified before and after). If no correct fix exists, the agent stops and asks. Biome's `noTsIgnore` and `suppressions/unused` back this up; the rest is review. Consider adding an ESLint rule or a grep in CI that counts suppression comments into the ratchet.

## 5. Custom guards: turning conventions into lint

`eslint/project-guards.js` is a local ESLint plugin (`project/*`). Most rules are 3 lines because they use two helpers:

- `selectorRule(selector, message, description)`: report any AST node matching an esquery selector. Example: `CallExpression[callee.name=/^use[A-Z]\w*Store$/][arguments.length=0]` = "Zustand store read without a selector".
- `restrictedImports`: typescript-eslint's `no-restricted-imports` registered under several project ids (`pure-module-imports`, `ui-agnostic-imports`, `component-imports`, `hook-imports`, `http-client-imports`) with options set per glob in `eslint.config.js`. This is how **architecture** is enforced: `project/layer-boundaries` keeps imports flowing `app > pages > features > domain > shared`; business logic (`domain/`) cannot import React, UI libraries, i18n, query, router, stores or the HTTP layer; shared UI cannot import anything business-specific; feature UI cannot touch the API layer, query or stores. See `architecture.md`.

Every message tells the reader **what to do instead**, not only what is wrong. That matters more for agents than humans: the message is the fix instruction.

Larger guards (`eslint/guards/nullish.js`, `unions.js`) cover null handling (no literal fallbacks outside mappers, no null checks in components, null↔undefined only at the boundary) and unions (discriminant required, no `in` narrowing, `Record` keyed by union, switch-or-map instead of if-chains).

Recipe for a new rule:
1. Write the rule in `AGENTS.md` with `(project/<id>)` after it.
2. Add it to `project-guards.js` (selector rule when possible), register in `eslint.config.js` as `error` (tier 1) or `warn` (tier 2).
3. `pnpm lint:ratchet:update` to baseline existing hits; commit.

## 6. Tooling contract (who owns what)

- **Biome** owns formatting, import order, Tailwind class order, core JS/TS, a11y, complexity. Fast, runs on every file.
- **ESLint** owns React semantics, type-aware checks and project guards only. Rules Biome already covers stay off in ESLint, so one finding never appears twice.
- **Knip** is whole-project only, so it never runs per file or per commit: pre-push and CI.
- **tsc** is `pnpm type-check`; not in a hook (too slow), must be in CI.
- **React Doctor** is a second opinion on React semantics (effects, renders, query invalidation, security) with a score. It runs with `--scope lines`, which matches the changed-lines gate; `--scope changed` also reports old findings anywhere in a touched file. Pin the version: a new release adds rules and shifts the score.
- Generated code (`src/shared/api/generated`) and shadcn primitives (`src/shared/ui/primitives`) are not linted: they are rewritten by `pnpm generate:api` and the shadcn CLI, so fixes there would be lost.

## 7. Git and authorship

- Branch names (`validate-branch-name`), Conventional Commits (`commitlint`), header ≤ 100, base branch `develop`.
- No AI attribution in commits or PRs: `.claude/settings.json` sets `attribution.commit/pr` to empty, and `block-ai-attribution.mjs` denies Bash commands that would write `Co-Authored-By: <AI>`, "Generated with", session links or the robot emoji.
- No `--no-verify`. Without CI this is the hole in the whole system: anyone can skip every hook. CI closes it.

## 8. Cross-platform

All hooks and scripts are plain Node (no bash, jq, or global binaries), call tools through `node node_modules/<tool>/bin/...` instead of `.cmd` shims, and chunk file lists under the Windows command-line limit. `.gitattributes` forces LF; `.editorconfig` matches Biome.

## 9. Common leaks (check these when auditing any repo)

- **No CI.** Local hooks are skipped by `--no-verify`, by a clone without `pnpm install`, and by web-UI merges. `tsc` usually runs in no hook. CI plus a required check closes this.
- **Protected branches not protected.** A branch-name rule that accepts `develop` does not stop commits on `develop`. Block them in pre-commit and turn on branch protection on the host.
- **Palette colors slip past "tokens only".** `text-red-600` is a valid Tailwind class, so unknown-class and arbitrary-value checks miss it. Restrict palette utilities explicitly (template does).
- **Suppression comments pile up** while the rules say "never silence". Count them in the ratchet so the number can only fall.
- **Two rule files drift.** A local `CLAUDE.md` or Cursor rule that repeats `AGENTS.md` goes stale. Keep one source; the others point to it.
- **A whole-file rule override to allow one legacy line.** It lets every future violation in that file through. Use the legacy list (changed-lines only) instead.
- **Shared helpers that break their own rules** (natural-language i18n keys in error states, palette colors in page states). Agents copy nearby code; fix the shared pieces first.
- **No tests for pure modules.** The layer rules make `domain/` trivially testable; add Vitest for it.
