# CLAUDE.md

Project rules, commands, tooling contract and git conventions are in `AGENTS.md`. Read it first; it is the single source of rules for every AI tool. Do not repeat its rules here.

## Claude-specific

- Hooks in `.claude/settings.json` run on every edit: the edited file is formatted and gated (`scripts/lint-changed.mjs`). A blocked edit prints the findings; fix all of them before moving on. Never silence a finding: apply the fix, refactor if structural, or stop and ask.
- New stylesheets and color literals outside the theme blocks of `src/index.css` are refused by a PreToolUse hook. Use Tailwind classes and theme tokens.
- Commit and PR text carries no AI attribution (hook-enforced).
- Verify with `pnpm type-check` and `pnpm lint` before saying a change is done. After cleaning files, run `pnpm lint:ratchet:update` and commit `lint-baseline.json`.

<!-- ADAPT: local-only notes (QA logins, domain rules that change often) go below. If this file must stay out of git, add `/CLAUDE.md` to .git/info/exclude. -->
