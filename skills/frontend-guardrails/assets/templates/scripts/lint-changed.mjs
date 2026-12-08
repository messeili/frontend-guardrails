#!/usr/bin/env node
// Two-tier gate for touched files (AGENTS.md > Tooling contract). Severity is the tier:
// - tier 1 (`error`): any finding anywhere in a touched file blocks, except in
//   LEGACY_CHANGED_LINES_ONLY files, where only added or changed lines count;
// - tier 2 (`warn`, size/structure rules): only added or changed lines count;
// - a new file (added in the diff, or untracked in --staged mode): everything counts.
// Usage: --staged [files] (lint-staged and the Claude edit hook: working tree vs HEAD)
// | --base <ref> (CI). --base also runs knip (whole project, ~3s); --no-knip skips it,
// --knip-only skips Biome/ESLint. The Claude edit hook imports lintChanged().
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { baseRef } from './lib/base.mjs'
import { DEPENDENCY_TYPES, knipIssues, runKnip } from './lib/knip.mjs'
import {
  chunkFiles,
  isMain,
  ROOT,
  runTool,
  samePath,
  toRepoPath,
} from './lib/tools.mjs'

/**
 * Legacy files with the most tier-1 findings: tier 1 is gated on changed lines only.
 * Rules stay `error` for them, so editors still show every finding. Remove an entry
 * when the file is refactored; adding one needs reviewer approval in the PR.
 */
const LEGACY_CHANGED_LINES_ONLY = {
  // ADAPT: brownfield repos list their worst files here, one line each with a
  // date and reason, e.g.
  // 'src/features/tasks/task-board.tsx': '2026-12-07: 80 findings; inline styles',
  // Greenfield repos keep this empty forever.
}

const LINTABLE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|json|jsonc|css)$/
const ESLINTABLE = /\.(ts|tsx|mts|cts|jsx)$/
// Biome rules that are tier 2 (changed lines only). Every other Biome finding,
// whatever severity Biome gives it, is tier 1, like ESLint (eslint.config.js).
const BIOME_TIER_2 = new Set([
  'lint/complexity/noExcessiveCognitiveComplexity',
  'lint/complexity/noExcessiveLinesPerFunction',
  'lint/style/noExcessiveLinesPerFile',
])
// Keep git's output machine-readable whatever the user's git config says.
const GIT_DIFF_FLAGS = [
  '-c',
  'core.quotePath=false',
  'diff',
  // Paths relative to this package, so a frontend in a subfolder of the git
  // repo (or a workspace package) matches what the tools report.
  '--relative',
  '--no-color',
  '--no-ext-diff',
  '--src-prefix=a/',
  '--dst-prefix=b/',
  '-U0',
  '-M',
  '--diff-filter=ACMR',
]

/** Tool or git failure; the CLI exits 2, the edit hook reports it. */
function fail(msg) {
  throw new Error(msg)
}

function git(gitArgs) {
  const r = spawnSync('git', gitArgs, {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    windowsHide: true,
  })
  if (r.error) {
    fail(`git failed to start: ${r.error.message}`)
  }
  if (r.status !== 0) {
    fail(`git exited ${r.status}\n${r.stderr}`)
  }
  return r.stdout || ''
}

/** Run Biome or ESLint over `files` in chunks; return each chunk's stdout. */
function lintChunks(tool, args, files) {
  return chunkFiles(files).map((chunk) => {
    let r
    try {
      r = runTool(tool, [...args, ...chunk])
    } catch (e) {
      fail(e.message)
    }
    // 0 = clean, 1 = findings. Anything else is a crash or bad config.
    if (r.status !== 0 && r.status !== 1) {
      fail(`${tool} exited ${r.status}\n${r.stderr}`)
    }
    if (!r.stdout.trim()) {
      fail(`${tool} produced no JSON output\n${r.stderr}`)
    }
    return r.stdout
  })
}

/** Line numbers of one `@@ -a,b +c,d @@` hunk header on the "+" side. */
function hunkLines(header) {
  const m = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(header)
  if (!m) {
    return []
  }
  const start = Number(m[1])
  const count = m[2] === undefined ? 1 : Number(m[2])
  return Array.from({ length: count }, (_, i) => start + i)
}

/** Start a file section at a `+++ ` line; `--- /dev/null` before it means added. */
function startFile(state, line, previous) {
  // Git appends a tab after names that contain a space.
  state.file = line.startsWith('+++ b/')
    ? line.slice(6).replace(/\t$/, '')
    : null
  if (!state.file) {
    return
  }
  state.lines.set(state.file, new Set())
  if (previous === '--- /dev/null') {
    state.newFiles.add(state.file)
  }
}

/** Parse unified diff output into { lines: Map<file, Set<line>>, newFiles }. */
function parseDiff(out) {
  const state = { lines: new Map(), newFiles: new Set(), file: null }
  let previous = ''
  for (const line of out.split(/\r?\n/)) {
    if (line.startsWith('+++ ')) {
      startFile(state, line, previous)
    } else if (state.file && line.startsWith('@@ ')) {
      for (const n of hunkLines(line)) {
        state.lines.get(state.file).add(n)
      }
    }
    previous = line
  }
  return { lines: state.lines, newFiles: state.newFiles }
}

/** Untracked files among `files` count as new, every line changed. */
function addUntracked(diff, files) {
  const out = git([
    'ls-files',
    '-z',
    '--others',
    '--exclude-standard',
    '--',
    ...files,
  ])
  for (const file of out.split('\0').filter(Boolean)) {
    const text = readFileSync(path.join(ROOT, file), 'utf8')
    const count = text.split('\n').length
    diff.lines.set(
      file,
      new Set(Array.from({ length: count }, (_, i) => i + 1))
    )
    diff.newFiles.add(file)
  }
}

// git's well-known id of the empty tree.
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904'

/** False in a repo with no commits yet. */
function hasHead() {
  return (
    spawnSync('git', ['rev-parse', '--verify', '--quiet', 'HEAD'], {
      cwd: ROOT,
      windowsHide: true,
    }).status === 0
  )
}

/**
 * A move or rename with no content change has no `+++` hunk, but it can put
 * the file under different rules (another layer folder): lint it as touched.
 */
function addPureRenames(diff, revs) {
  const out = git([
    '-c',
    'core.quotePath=false',
    'diff',
    '--relative',
    '--name-status',
    '-z',
    '-M',
    '--diff-filter=R',
    ...revs,
  ])
  const parts = out.split('\0').filter(Boolean)
  for (let i = 0; i + 2 < parts.length + 1; i += 3) {
    const to = parts[i + 2]
    if (to !== undefined && !diff.lines.has(to)) {
      diff.lines.set(to, new Set())
    }
  }
}

/** Changed lines vs HEAD (staged: working tree, limited to `files`) or vs base...HEAD. */
function changedLines({ base, files }) {
  if (base) {
    // The empty tree shares no history with HEAD: compare directly.
    const revs = base === EMPTY_TREE ? [EMPTY_TREE, 'HEAD'] : [`${base}...HEAD`]
    const diff = parseDiff(git([...GIT_DIFF_FLAGS, ...revs]))
    addPureRenames(diff, revs)
    return diff
  }
  // No pathspec, so a staged rename is a rename and not a new file. Before
  // the first commit there is no HEAD: diff against the empty tree, so every
  // file is new and fully gated.
  const head = hasHead() ? 'HEAD' : EMPTY_TREE
  const diff = parseDiff(git([...GIT_DIFF_FLAGS, head]))
  addPureRenames(diff, [head])
  if (files.length === 0) {
    return diff
  }
  const wanted = files.map((f) => toRepoPath(path.resolve(ROOT, f)))
  for (const f of diff.lines.keys()) {
    if (!wanted.some((w) => samePath(w, f))) {
      diff.lines.delete(f)
    }
  }
  addUntracked(diff, wanted)
  return diff
}

/** Biome's text lives in `description`, a string `message` or a message array. */
function biomeMessage(d) {
  if (d.description) {
    return String(d.description).split('\n')[0]
  }
  if (typeof d.message === 'string') {
    return d.message.split('\n')[0]
  }
  if (Array.isArray(d.message)) {
    return d.message
      .map((m) => m.content ?? '')
      .join('')
      .split('\n')[0]
  }
  return ''
}

/** Biome findings (lint, format, import order); severity is the tier. */
function biomeFindings(files) {
  if (files.length === 0) {
    return []
  }
  const outputs = lintChunks(
    'biome',
    [
      'check',
      '--reporter=json',
      '--max-diagnostics=none',
      '--no-errors-on-unmatched',
    ],
    files
  )
  return outputs
    .flatMap((out) => JSON.parse(out).diagnostics)
    .filter((d) => d.severity === 'error' || d.severity === 'warning')
    .map((d) => {
      const line = d.location?.start?.line
      if (line === undefined && String(d.category).startsWith('lint/')) {
        fail(
          `biome reported ${d.category} without a line: reporter format changed?`
        )
      }
      return { d, line: line ?? 0 }
    })
    .map(({ d, line }) => ({
      tool: 'biome',
      file: toRepoPath(d.location?.path ?? ''),
      line,
      severity: BIOME_TIER_2.has(d.category) ? 'warning' : 'error',
      rule: d.category,
      message: biomeMessage(d) || 'not formatted (run pnpm format)',
    }))
}

/** ESLint findings; severity is the tier (error = 1, warning = 2). */
function eslintFindings(files) {
  if (files.length === 0) {
    return []
  }
  const outputs = lintChunks(
    'eslint',
    ['-f', 'json', '--no-error-on-unmatched-pattern'],
    files
  )
  return outputs.flatMap((out) =>
    JSON.parse(out).flatMap((f) =>
      f.messages
        // A fatal message (syntax error, file outside the TS project) has no
        // rule id; it blocks, or the file would pass with no ESLint check.
        .filter((m) => m.ruleId || m.fatal)
        .map((m) => ({
          tool: 'eslint',
          file: toRepoPath(f.filePath),
          line: m.line ?? 0,
          severity: m.fatal || m.severity === 2 ? 'error' : 'warning',
          rule: m.ruleId ?? 'eslint:fatal',
          message: m.message,
        }))
    )
  )
}

// Knip types tied to a code line: gated when that line was added or changed.
const KNIP_LINE_TYPES = new Set([
  'exports',
  'nsExports',
  'types',
  'nsTypes',
  'duplicates',
  'enumMembers',
  'classMembers',
])

function knipBaseline() {
  const file = path.join(ROOT, 'lint-baseline.json')
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
}

/** Shape a knip issue like a Biome/ESLint finding so it prints the same way. */
function knipFinding(x, line, message) {
  return {
    tool: 'knip',
    file: x.file,
    line,
    severity: 'error',
    rule: `knip:${x.type}`,
    message,
  }
}

/** A new unused file, or an unused symbol reported on an added or changed line. */
function knipLineFinding(x, lines) {
  const changed = lines.get(x.file)
  if (!changed) {
    return null
  }
  if (x.type === 'files') {
    return knipFinding(x, 1, 'unused file (nothing imports it)')
  }
  const hit = [x.line].flat().find((n) => changed.has(n))
  return hit ? knipFinding(x, hit, `unused ${x.type}: ${x.name}`) : null
}

/**
 * Dependency issues have no reliable changed line (removing an import can orphan a
 * package), so a type fails when its count exceeds the baseline.
 */
function knipDependencyFindings(issues, lines) {
  const baseline = knipBaseline()
  return [...DEPENDENCY_TYPES].flatMap((type) => {
    const list = issues.filter((x) => x.type === type)
    const allowed = baseline[`knip:${type}`] ?? 0
    if (list.length <= allowed) {
      return []
    }
    const onChanged = list.filter((x) => lines.get(x.file)?.has(x.line))
    return (onChanged.length ? onChanged : list).map((x) =>
      knipFinding(
        x,
        x.line,
        `${type}: ${x.name} (${list.length} > baseline ${allowed})`
      )
    )
  })
}

/** Knip findings this diff introduced: new unused files, exports on changed lines, extra deps. */
function knipFindings(lines) {
  let issues
  try {
    issues = knipIssues(runKnip())
  } catch (e) {
    fail(e.message)
  }
  const lineFindings = issues
    .filter((x) => x.type === 'files' || KNIP_LINE_TYPES.has(x.type))
    .map((x) => knipLineFinding(x, lines))
    .filter(Boolean)
  return [...lineFindings, ...knipDependencyFindings(issues, lines)]
}

/** Why a finding blocks, or null when it does not. */
function blockReason(x, { lines, newFiles }) {
  if (newFiles.has(x.file)) {
    return 'new file'
  }
  if (lines.get(x.file)?.has(x.line)) {
    return 'changed line'
  }
  if (x.severity === 'error' && !LEGACY_CHANGED_LINES_ONLY[x.file]) {
    return 'touched file'
  }
  return null
}

/**
 * Run the gate. `staged` diffs the working tree vs HEAD for `files` (all when empty);
 * `base` diffs base...HEAD. knip: 'with' | 'only' | 'off'. Throws on tool failure.
 */
export function lintChanged({ base = null, files = [], knip = 'off' } = {}) {
  const diff = changedLines({ base, files })
  const lintable = [...diff.lines.keys()].filter((f) => LINTABLE.test(f))
  const findings =
    knip === 'only'
      ? []
      : [
          ...biomeFindings(lintable),
          ...eslintFindings(lintable.filter((f) => ESLINTABLE.test(f))),
        ]
  const blocking = findings
    .map((x) => ({ ...x, reason: blockReason(x, diff) }))
    .filter((x) => x.reason)
  if (knip !== 'off') {
    const extra = knipFindings(diff.lines)
    blocking.push(...extra.map((x) => ({ ...x, reason: 'knip' })))
  }
  blocking.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)
  return { files: lintable, blocking }
}

/** One finding as `file:line  severity  rule  message  [tool, reason]`. */
export function formatFinding(x) {
  return `${x.file}:${x.line}  ${x.severity}  ${x.rule}  ${x.message}  [${x.tool}, ${x.reason}]`
}

export const GATE_HELP =
  'Tier 1 (error): a touched file must be clean everywhere. Tier 2 (warning): only lines you added or changed count. New files: everything counts. See AGENTS.md > Tooling contract.'

/**
 * `--base` with no ref uses the configured base branch (package.json
 * guardrails). Missing everywhere (first push): the empty tree, so every file
 * is new and fully gated.
 */
function resolveBase(given) {
  if (given !== undefined && !given.startsWith('--')) {
    return given
  }
  return baseRef() ?? EMPTY_TREE
}

/** Knip mode from the flags: off per commit, 'only' or 'with' otherwise. */
function knipMode(args, staged) {
  if (args.includes('--knip-only')) {
    return 'only'
  }
  // Knip analyses the whole project, so it stays out of the per-commit staged run.
  return staged || args.includes('--no-knip') ? 'off' : 'with'
}

/** Print the result; returns the exit code. */
function report(result, knip) {
  if (result.blocking.length > 0) {
    for (const x of result.blocking) {
      console.error(formatFinding(x))
    }
    const knipHelp =
      knip === 'off' ? '' : ' Knip: no new unused files, exports or deps.'
    console.error(
      `\nlint-changed: ${result.blocking.length} problem(s). ${GATE_HELP}${knipHelp}`
    )
    return 1
  }
  const withKnip = knip === 'off' ? '' : ', knip'
  if (result.files.length === 0) {
    console.log(`lint-changed: no lintable changes${withKnip && ', knip ok'}`)
  } else {
    const tools = knip === 'only' ? 'knip' : `biome, eslint${withKnip}`
    console.log(`lint-changed: ${result.files.length} file(s) ok (${tools})`)
  }
  return 0
}

function main(args) {
  const staged = args.includes('--staged')
  const baseIdx = args.indexOf('--base')
  const base = baseIdx < 0 ? null : resolveBase(args[baseIdx + 1])
  if (!staged && !base) {
    console.error(
      'usage: lint-changed.mjs --staged [files...] | --base [ref] [--no-knip | --knip-only]'
    )
    return 2
  }
  const files = args.filter((a, i) => !a.startsWith('--') && i !== baseIdx + 1)
  const knip = knipMode(args, staged)
  return report(lintChanged({ base, files, knip }), knip)
}

if (isMain(import.meta.url)) {
  try {
    process.exit(main(process.argv.slice(2)))
  } catch (e) {
    console.error(e.message)
    process.exit(2)
  }
}
