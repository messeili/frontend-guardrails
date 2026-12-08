#!/usr/bin/env node
// Shared components need a story: it is their docs, their visual baseline and
// (through @storybook/addon-vitest + addon-a11y) their render and a11y test.
// --base [ref]: fail when a component file ADDED since ref (default: the
//   configured base branch) has no story.
// --all: list every component without a story (backlog, report only, exit 0).
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { baseRef } from './lib/base.mjs'
import { ROOT } from './lib/tools.mjs'

// ADAPT: folders whose components must have stories: the business-agnostic
// design system. Feature UI is optional; add 'src/features/' to require it.
const REQUIRED_UNDER = ['src/shared/ui/']
const EXEMPT = [
  /^src\/shared\/ui\/primitives\//, // shadcn primitives, vendored
  /\.(stories|test)\.tsx$/,
  /(^|\/)index\.tsx$/,
  /-icons\.tsx$/,
]

/** True when a .tsx file is a component that must ship with a story. */
function needsStory(file) {
  return (
    file.endsWith('.tsx') &&
    REQUIRED_UNDER.some((dir) => file.startsWith(dir)) &&
    !EXEMPT.some((re) => re.test(file))
  )
}

const storyOf = (file) => file.replace(/\.tsx$/, '.stories.tsx')

function git(args) {
  const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' })
  if (r.status !== 0) {
    console.error(`git ${args.join(' ')} failed\n${r.stderr}`)
    process.exit(2)
  }
  return r.stdout.split('\n').filter(Boolean)
}

const argv = process.argv.slice(2)
const all = argv.includes('--all')
const baseAt = argv.indexOf('--base')
const given = baseAt === -1 ? undefined : argv[baseAt + 1]
const base = given === undefined || given.startsWith('--') ? baseRef() : given
// No base yet (first push) or --all: judge every tracked component.
const files =
  all || base === null
    ? git(['ls-files'])
    : git([
        'diff',
        '--relative',
        '--name-only',
        '--diff-filter=A',
        `${base}...HEAD`,
      ])
const missing = files
  .filter(needsStory)
  .filter((f) => !existsSync(path.join(ROOT, storyOf(f))))

if (missing.length === 0) {
  console.log('stories ok')
  process.exit(0)
}
const list = missing.map((f) => `  ${f} -> ${storyOf(f)}`).join('\n')
if (all) {
  console.log(`${missing.length} components without a story:\n${list}`)
  process.exit(0)
}
console.error(
  `New components without a story:\n${list}\nAdd a story per state (default, loading, empty, error, long text, RTL).`
)
process.exit(1)
