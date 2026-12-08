/**
 * Conventional Commits, enforced by the husky commit-msg hook.
 * Types: feat, fix, chore, refactor, docs, style, perf, test, ci, build, revert.
 * Merge commits created by the Git host server-side and never
 * pass through this hook.
 */
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'header-max-length': [2, 'always', 100],
    'body-max-line-length': [0],
  },
}
