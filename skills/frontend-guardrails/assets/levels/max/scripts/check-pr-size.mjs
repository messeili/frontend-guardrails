#!/usr/bin/env node
// Small PRs get real reviews. Counts added + deleted lines vs --base, without
// lockfiles, generated code, baselines and snapshots.
// Warns above WARN, fails above FAIL (a split-up plan is the fix, not a bypass).
import { spawnSync } from 'node:child_process'
import { baseRef } from './lib/base.mjs'
import { ROOT } from './lib/tools.mjs'

const WARN = 400 // ADAPT
const FAIL = 1000 // ADAPT
const IGNORED = [
  /(^|\/)pnpm-lock\.yaml$/,
  /^src\/api\/generated\//,
  /^lint-baseline\.json$/,
  /-snapshots\//,
  /\.snap$/,
  /^src\/i18n\/locales\//,
]

const argv = process.argv.slice(2)
const at = argv.indexOf('--base')
const base = at === -1 ? baseRef() : argv[at + 1]
if (base === null || base === undefined) {
  console.log('pr size: no base branch yet, skipped')
  process.exit(0)
}
const r = spawnSync('git', ['diff', '--relative', '--numstat', `${base}...HEAD`], {
  cwd: ROOT,
  encoding: 'utf8',
})
if (r.status !== 0) {
  console.error(r.stderr)
  process.exit(2)
}

let total = 0
for (const line of r.stdout.split('\n').filter(Boolean)) {
  const [added, deleted, file] = line.split('\t')
  if (added === '-' || IGNORED.some((re) => re.test(file))) {
    continue
  }
  total += Number(added) + Number(deleted)
}

if (total > FAIL) {
  console.error(
    `PR changes ${total} lines (limit ${FAIL}). Split it: setup/refactor first, behaviour change second.`
  )
  process.exit(1)
}
if (total > WARN) {
  console.warn(`PR changes ${total} lines; reviews get shallow above ${WARN}.`)
}
console.log(`pr size ok: ${total} lines`)
