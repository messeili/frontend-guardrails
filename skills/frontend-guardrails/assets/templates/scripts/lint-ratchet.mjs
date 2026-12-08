#!/usr/bin/env node
// `pnpm lint`: per-rule finding counts (errors and warnings alike) may only go down
// vs lint-baseline.json, so old violations never fail a whole-repo run.
// --update locks in lower counts (a count can only go down; --allow-raise is for
// lint-tool upgrades and needs a reason in the PR).
// --fix applies safe formatting and import-order fixes only, then counts.
// --against <ref>: fail if lint-baseline.json is higher than on <ref> (CI).
// --with-tsc: also count TypeScript errors per code as tsc:TSxxxx (repos that
// cannot be at zero tsc errors yet).
// Biome format/import-order findings count as biome:format / biome:assist/...
// Knip findings are counted per issue type as knip:<type> under the same rule.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { knipCounts, knipIssues, runKnip } from './lib/knip.mjs'
import { chunkFiles, ROOT, runTool, toRepoPath } from './lib/tools.mjs'

const BASELINE = path.join(ROOT, 'lint-baseline.json')
const update = process.argv.includes('--update')
const fix = process.argv.includes('--fix')
const allowRaise = process.argv.includes('--allow-raise')
const withTsc = process.argv.includes('--with-tsc')
const againstAt = process.argv.indexOf('--against')
const against = againstAt === -1 ? undefined : process.argv[againstAt + 1]
if (againstAt !== -1 && (!against || against.startsWith('-'))) {
  die('--against requires a Git ref')
}

function die(msg) {
  console.error(msg)
  process.exit(2)
}

function git(args) {
  const r = spawnSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    windowsHide: true,
  })
  if (r.error || r.status !== 0) {
    die(`git ${args[0]} failed (exit ${r.status})
${r.stderr ?? ''}`)
  }
  return r.stdout
}

/** Run a lint tool; 0 = clean and 1 = findings are both fine. */
function lint(tool, args) {
  let r
  try {
    r = runTool(tool, args)
  } catch (e) {
    die(e.message)
  }
  if ((r.status !== 0 && r.status !== 1) || !r.stdout) {
    die(`${tool} failed (exit ${r.status})
${r.stderr}`)
  }
  return r.stdout
}

/** Only tracked files count, so untracked work in progress never blocks a push. */
const ALL_TRACKED = git(['ls-files', '-z']).split('\0').filter(Boolean)
const TRACKED_SET = new Set(ALL_TRACKED)
const ESLINT_FILES = ALL_TRACKED.filter((f) =>
  /\.(ts|tsx|mts|cts|jsx)$/.test(f)
)

/** Biome and ESLint fixes over the repo; remaining findings are counted next. */
/**
 * Safe fixes only: Biome formatting, import order and class order. Lint
 * autofixes can change behaviour, so they are applied per file by a person
 * (`eslint --fix <file>`), never repo-wide.
 */
function applyFixes() {
  lint('biome', [
    'check',
    '--write',
    '--linter-enabled=false',
    '--reporter=json',
    '.',
  ])
}

function biomeCounts() {
  const out = lint('biome', [
    'check',
    '--reporter=json',
    '--max-diagnostics=none',
    '.',
  ])
  const { diagnostics } = JSON.parse(out)
  const counts = {}
  for (const d of diagnostics) {
    if (d.severity !== 'warning' && d.severity !== 'error') {
      continue
    }
    if (!TRACKED_SET.has(toRepoPath(d.location?.path ?? ''))) {
      continue
    }
    const k = `biome:${d.category}`
    counts[k] = (counts[k] ?? 0) + 1
  }
  return counts
}

/**
 * Count key of one ESLint message. Fatal parse errors count too, so a file
 * ESLint cannot read never looks like an improvement.
 */
function eslintKey(m) {
  if (m.ruleId) {
    return `eslint:${m.ruleId}`
  }
  return m.fatal ? 'eslint:fatal' : null
}

function eslintCounts() {
  const counts = {}
  // Chunked: the full file list is longer than a Windows command line allows.
  for (const chunk of chunkFiles(ESLINT_FILES)) {
    const out = lint('eslint', [
      '-f',
      'json',
      '--no-error-on-unmatched-pattern',
      ...chunk,
    ])
    for (const m of JSON.parse(out).flatMap((file) => file.messages)) {
      const k = eslintKey(m)
      if (k !== null) {
        counts[k] = (counts[k] ?? 0) + 1
      }
    }
  }
  return counts
}

function knipCountsTracked() {
  let report
  try {
    report = runKnip()
  } catch (e) {
    die(e.message)
  }
  return knipCounts(knipIssues(report).filter((x) => TRACKED_SET.has(x.file)))
}

// Suppression comments count like findings, so "never silence lint" is
// enforced: the number of disables can only go down.
const SUPPRESSIONS = {
  'suppressions:eslint-disable': /eslint-disable/g,
  'suppressions:biome-ignore': /biome-ignore/g,
  'suppressions:ts-ignore': /@ts-(ignore|expect-error|nocheck)/g,
}
const SUPPRESSION_SCOPE = /^src\/.*\.(ts|tsx|js|jsx|css)$/
const SUPPRESSION_SKIP = /^src\/shared\/(api\/generated|ui\/primitives)\//

function suppressionCounts() {
  const counts = {}
  for (const file of ALL_TRACKED) {
    const abs = path.join(ROOT, file)
    if (
      !SUPPRESSION_SCOPE.test(file) ||
      SUPPRESSION_SKIP.test(file) ||
      !existsSync(abs)
    ) {
      continue
    }
    const text = readFileSync(abs, 'utf8')
    for (const [key, re] of Object.entries(SUPPRESSIONS)) {
      const n = text.match(re)?.length ?? 0
      if (n > 0) {
        counts[key] = (counts[key] ?? 0) + n
      }
    }
  }
  return counts
}

/** TypeScript errors per code (tsc:TS2322), for repos not yet at zero. */
function tscCounts() {
  const r = runTool('tsc', ['-b', '--noEmit', '--pretty', 'false'])
  const counts = {}
  for (const m of r.stdout.matchAll(/error (TS\d+):/g)) {
    counts[`tsc:${m[1]}`] = (counts[`tsc:${m[1]}`] ?? 0) + 1
  }
  if (r.status !== 0 && Object.keys(counts).length === 0) {
    die(`tsc failed without reporting errors\n${r.stdout}${r.stderr}`)
  }
  return counts
}

function checkEstablishedBaseline(ref) {
  const commit = git(['rev-parse', '--verify', `${ref}^{commit}`]).trim()
  const name = 'lint-baseline.json'
  if (!git(['ls-tree', '-z', commit, '--', name])) {
    return // Initial adoption: verify the proposed counts below.
  }
  const before = JSON.parse(git(['show', `${commit}:./${name}`]))
  const now = JSON.parse(readFileSync(BASELINE, 'utf8'))
  const raised = Object.entries(now)
    .filter(([k, n]) => n > (before[k] ?? 0))
    .map(([k, n]) => `${k}: ${before[k] ?? 0} -> ${n}`)
  if (raised.length > 0) {
    console.error(
      `lint-baseline.json is higher than on ${against}:\n  ${raised.join('\n  ')}\nOnly a lint-tool upgrade may raise it, with a reason in the PR and a code owner's review.`
    )
    process.exit(1)
  }
  console.log(`baseline ok: not raised vs ${against}`)
  process.exit(0)
}

if (against !== undefined) {
  checkEstablishedBaseline(against)
}

if (fix) {
  applyFixes()
}
const current = {
  ...biomeCounts(),
  ...eslintCounts(),
  ...knipCountsTracked(),
  ...suppressionCounts(),
  ...(withTsc ? tscCounts() : {}),
}
const sorted = Object.fromEntries(
  Object.entries(current).sort(([a], [b]) => a.localeCompare(b))
)
const total = Object.values(current).reduce((a, b) => a + b, 0)

if (against !== undefined) {
  const proposed = JSON.parse(readFileSync(BASELINE, 'utf8'))
  for (const rule of new Set([...Object.keys(proposed), ...Object.keys(current)])) {
    if ((proposed[rule] ?? 0) !== (current[rule] ?? 0)) {
      die(`initial baseline differs from measured count for ${rule}`)
    }
  }
  console.log('initial baseline matches measured findings')
  process.exit(0)
}

if (update) {
  const old = existsSync(BASELINE)
    ? JSON.parse(readFileSync(BASELINE, 'utf8'))
    : undefined
  const raised = Object.entries(sorted).filter(
    ([k, n]) => old !== undefined && n > (old[k] ?? 0)
  )
  if (raised.length > 0 && !allowRaise) {
    console.error(
      `refusing to raise the baseline:\n  ${raised.map(([k, n]) => `${k}: ${old?.[k] ?? 0} -> ${n}`).join('\n  ')}\nFix the new findings. A lint-tool upgrade that adds findings uses --allow-raise, with a reason in the PR.`
    )
    process.exit(1)
  }
  writeFileSync(BASELINE, `${JSON.stringify(sorted, null, 2)}\n`)
  console.log(
    `baseline written: ${Object.keys(sorted).length} rules, ${total} findings`
  )
  process.exit(0)
}

if (!existsSync(BASELINE)) {
  console.error(`${BASELINE} missing. Run: pnpm lint:ratchet:update`)
  process.exit(2)
}
const baseline = JSON.parse(readFileSync(BASELINE, 'utf8'))
const regressions = []
const improvements = []
for (const rule of new Set([
  ...Object.keys(baseline),
  ...Object.keys(current),
])) {
  const was = baseline[rule] ?? 0
  const now = current[rule] ?? 0
  if (now > was) {
    regressions.push(`${rule}: ${was} -> ${now}`)
  } else if (now < was) {
    improvements.push(`${rule}: ${was} -> ${now}`)
  }
}
if (improvements.length) {
  console.log(
    `improved (run pnpm lint:ratchet:update to lock in):\n  ${improvements.join('\n  ')}`
  )
}
if (regressions.length) {
  console.error(
    `lint ratchet: finding count went up\n  ${regressions.join('\n  ')}\nFix the new findings; do not raise the baseline.`
  )
  process.exit(1)
}
console.log(`lint ratchet ok: ${total} findings, none added`)
