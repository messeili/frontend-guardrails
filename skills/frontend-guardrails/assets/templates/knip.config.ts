import type { KnipConfig } from 'knip'

// Knip 6 detects Vite, Vitest, Storybook, Orval and CSS imports by itself.
const config: KnipConfig = {
  // Run by git hooks, not imported. ADAPT: add files that run without being
  // imported (service worker, one-off scripts).
  entry: ['scripts/base-ref.mjs'],
  // .claude/hooks are run by Claude Code, not imported.
  ignore: ['.claude/**'],
  // shadcn primitives are vendored: analysed (so what they import counts as
  // used) but never reported; unused ones are removed with the shadcn CLI.
  // Generated code is never edited by hand: Orval writes every endpoint.
  ignoreFiles: ['src/api/generated/**', 'src/components/ui/**'],
  ignoreIssues: {
    'src/api/generated/**': ['exports', 'types'],
    'src/components/ui/**': ['exports', 'types'],
  },
}

export default config
