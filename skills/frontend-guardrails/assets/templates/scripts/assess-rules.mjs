#!/usr/bin/env node
// Existing repos: dry-run every Biome and ESLint rule of the kit and recommend,
// per rule, how strictly it can be switched on without blocking work or
// changing behaviour. Read-only: changes no file in the repo.
// Usage: node scripts/assess-rules.mjs [--out docs/guardrails-assessment.md]
//   [--src src] [--small 5] [--hand-cap 20] [--share 0.1] [--legacy 40] [--days 90]
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { ESLint } from 'eslint'
import { chunkFiles, ROOT, runTool, toRepoPath } from './lib/tools.mjs'

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`)
  return i === -1 ? fallback : process.argv[i + 1]
}
const SRC = arg('src', 'src').replace(/\/$/, '')
const SMALL = Number(arg('small', '5')) // files per rule fixed by hand
const HAND_CAP = Number(arg('hand-cap', '20')) // hand-fixed files in the whole setup PR
const SHARE = Number(arg('share', '0.1')) // above this share of files: changed lines only
const LEGACY = Number(arg('legacy', '40')) // tier-1 findings in one file: legacy candidate
const DAYS = Number(arg('days', '90')) // churn window
const OUT = arg('out', undefined)

const die = (msg) => {
  console.error(msg)
  process.exit(2)
}

// Fixes that cannot change what the app does or how it looks: formatting,
// import order and form, type-only and comment rules. Applied as one codemod
// commit per tool. Everything not listed here is treated as a behaviour or
// visual risk.
const MECHANICAL = [
  /^biome:format$/,
  /^biome:assist\//,
  /^biome:lint\/style\/(useBlockStatements|useImportType|useExportType|useNodejsImportProtocol)$/,
  /^eslint:project\/no-relative-imports$/,
]
// Safe but manual: no runtime effect, still needs a person.
const SAFE_MANUAL = [
  /^biome:lint\/correctness\/noUnusedImports$/,
  /^biome:lint\/style\/useConst$/,
  /^eslint:no-warning-comments$/,
  /^eslint:@typescript-eslint\/consistent-type-assertions$/,
  /^eslint:@typescript-eslint\/no-unnecessary-type-assertion$/,
]
// Size and structure: always tier 2.
const SIZE = [
  /^biome:lint\/(complexity\/noExcessiveCognitiveComplexity|complexity\/noExcessiveLinesPerFunction|style\/noExcessiveLinesPerFile)$/,
  /^eslint:project\/(one-component-per-file|max-use-state|max-component-props)$/,
]
const matches = (list, rule) => list.some((re) => re.test(rule))

function git(args) {
  const r = spawnSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 1 << 28,
  })
  if (r.status !== 0) {
    die(`git ${args.join(' ')} failed\n${r.stderr}`)
  }
  return r.stdout
}

const VENDORED = new RegExp(
  `^${SRC}/(shared/api/generated|shared/ui/primitives)/`
)
const tracked = git(['ls-files', '-z']).split('\0').filter(Boolean)
const trackedSet = new Set(tracked)
const inSrc = (f) => f.startsWith(`${SRC}/`) && !VENDORED.test(f)
const sourceFiles = tracked.filter(
  (f) => inSrc(f) && /\.(ts|tsx|mts|cts|jsx)$/.test(f)
)
const jsFiles = tracked.filter((f) => inSrc(f) && /\.(js|mjs|cjs)$/.test(f))
if (sourceFiles.length === 0) {
  die(`No TypeScript files under ${SRC}/. Pass --src <folder>.`)
}

/** rule -> { findings, files: Map<file, count> } */
const rules = new Map()
const fatal = []
function add(rule, file) {
  const r = rules.get(rule) ?? { findings: 0, files: new Map() }
  r.findings += 1
  r.files.set(file, (r.files.get(file) ?? 0) + 1)
  rules.set(rule, r)
}

/** Runs a tool; anything but 0 (clean) or 1 (findings) with JSON is a crash. */
function run(tool, args) {
  const r = runTool(tool, args)
  if ((r.status !== 0 && r.status !== 1) || r.stdout.trim() === '') {
    die(
      `${tool} failed (exit ${r.status}); the report would be wrong.\n${r.stderr.slice(0, 2000)}`
    )
  }
  return JSON.parse(r.stdout)
}

const biome = run('biome', [
  'check',
  '--reporter=json',
  '--max-diagnostics=none',
  '.',
])
for (const d of biome.diagnostics ?? []) {
  const file = toRepoPath(d.location?.path ?? '')
  if (
    (d.severity === 'error' || d.severity === 'warning') &&
    trackedSet.has(file) &&
    !VENDORED.test(file)
  ) {
    add(`biome:${d.category}`, file)
  }
}
let linted = 0
for (const chunk of chunkFiles(sourceFiles)) {
  const results = run('eslint', [
    '-f',
    'json',
    '--no-error-on-unmatched-pattern',
    '--no-warn-ignored',
    ...chunk,
  ])
  linted += results.length
  for (const file of results) {
    const rel = toRepoPath(file.filePath)
    for (const m of file.messages) {
      if (m.fatal === true) {
        fatal.push(`${rel}: ${m.message}`)
      } else if (m.ruleId !== null) {
        add(`eslint:${m.ruleId}`, rel)
      }
    }
  }
}

// Which rules apply to how many files: a rule scoped by globs to folders this
// repo does not have applies to nothing and would look clean.
const eslint = new ESLint({ cwd: ROOT })
const applies = new Map()
for (const file of sourceFiles) {
  const config = await eslint.calculateConfigForFile(path.join(ROOT, file))
  for (const [rule, value] of Object.entries(config.rules ?? {})) {
    const level = Array.isArray(value) ? value[0] : value
    if (level !== 0 && level !== 'off') {
      applies.set(rule, (applies.get(rule) ?? 0) + 1)
    }
  }
}
// Every project guard should apply somewhere; one that applies to no file is
// scoped to folders this repo does not have (or turned off) and checks nothing.
const guards = (
  await import(pathToFileURL(path.join(ROOT, 'eslint/project-guards.js')).href)
).default
const dead = Object.keys(guards.rules)
  .map((r) => `project/${r}`)
  .filter((r) => (applies.get(r) ?? 0) === 0)
  .sort()

// Files changed recently: tier-1 rules force a full clean of these when touched.
const churn = new Set(
  git(['log', `--since=${DAYS}.days`, '--name-only', '--pretty=format:'])
    .split('\n')
    .filter((f) => sourceFiles.includes(f))
)

/** Placement and cleaning advice for one rule. */
function place(rule, files) {
  const share = files / sourceFiles.length
  if (matches(MECHANICAL, rule)) {
    return {
      tier: 1,
      place: 'tier 1',
      how: 'one codemod commit (safe autofix), then on',
      risk: '',
    }
  }
  if (matches(SIZE, rule)) {
    return {
      tier: 2,
      place: 'tier 2',
      how: 'size rule: split code when you touch it',
      risk: '',
    }
  }
  if (!matches(SAFE_MANUAL, rule)) {
    return {
      tier: 2,
      place: 'tier 2',
      how: 'changed lines only; fix each site with a test or a visual check; tier 1 at 0',
      risk: 'behaviour or visual',
    }
  }
  if (files <= SMALL) {
    return {
      tier: 1,
      place: 'tier 1',
      how: 'fix by hand in the setup PR',
      risk: '',
      hand: true,
    }
  }
  if (share <= SHARE) {
    return {
      tier: 1,
      place: 'tier 1 + baseline',
      how: 'touched files get cleaned',
      risk: '',
    }
  }
  return {
    tier: 2,
    place: 'tier 2',
    how: 'codemod or per-feature cleanup; tier 1 at 0',
    risk: '',
  }
}

const rows = [...rules.entries()]
  .map(([rule, r]) => ({
    rule,
    findings: r.findings,
    files: r.files,
    ...place(rule, r.files.size),
  }))
  .sort((a, b) => b.files.size - a.files.size)

// Cap the hand-fixed work in the setup PR; the rest is baselined.
let handFiles = 0
for (const row of rows
  .filter((r) => r.hand)
  .sort((a, b) => a.files.size - b.files.size)) {
  if (handFiles + row.files.size > HAND_CAP) {
    Object.assign(row, {
      place: 'tier 1 + baseline',
      how: 'touched files get cleaned (over the hand-fix cap)',
      hand: false,
    })
  } else {
    handFiles += row.files.size
  }
}

// After placement: which files carry tier-1 (non-mechanical) findings.
const tier1PerFile = new Map()
for (const row of rows.filter(
  (r) => r.tier === 1 && !matches(MECHANICAL, r.rule)
)) {
  for (const [file, n] of row.files) {
    tier1PerFile.set(file, (tier1PerFile.get(file) ?? 0) + n)
  }
}
const hotHit = [...churn].filter((f) => tier1PerFile.has(f))
const legacy = [...tier1PerFile.entries()]
  .filter(([, n]) => n >= LEGACY)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 15)
const withFindings = new Set(
  rows
    .flatMap((r) => [...r.files.keys()])
    .filter((f) => sourceFiles.includes(f))
)

const pct = (n, d) => `${d === 0 ? 0 : Math.round((n / d) * 100)}%`
const lines = [
  '# Guardrails assessment',
  '',
  `Source files under \`${SRC}/\` (TypeScript, without generated and vendored code): ${sourceFiles.length}, ESLint linted ${linted}. Files with no finding: ${sourceFiles.length - withFindings.size}.`,
  jsFiles.length > 0
    ? `**${jsFiles.length} JavaScript files under \`${SRC}/\` get Biome only, no ESLint rules.** Decide: convert, or extend the ESLint globs.`
    : '',
  `Thresholds: hand fixes up to ${SMALL} files per rule and ${HAND_CAP} in total; tier 1 + baseline up to ${Math.round(SHARE * 100)}% of files; behaviour/visual-risk rules always start in tier 2.`,
  '',
  fatal.length > 0
    ? `## Fix first: ${fatal.length} files ESLint cannot read\n\nThe lint setup does not fit these yet (file outside tsconfig, other syntax). Fix the config; never disable rules for it.\n\n${fatal
        .slice(0, 15)
        .map((e) => `- ${e}`)
        .join('\n')}\n`
    : '',
  dead.length > 0
    ? `## Rules that apply to no file\n\nScoped by folder globs this repo does not have, or off. They look clean but check nothing: point their globs at this repo's layout (eslint.config.js) or drop them with their AGENTS.md rule.\n\n${dead.map((r) => `- \`${r}\``).join('\n')}\n`
    : '',
  `## Impact on daily work\n\nFiles changed in the last ${DAYS} days: ${churn.size}. Of these, ${hotHit.length} (${pct(hotHit.length, churn.size)}) carry tier-1 findings that must be cleaned when next touched. Above ~20%, move more rules to tier 2 (--share) before switching on the hooks.\n`,
  '## Rules',
  '',
  '| Rule | Findings | Files | Placement | How to clean | Risk |',
  '| --- | ---: | ---: | --- | --- | --- |',
  ...rows.map(
    (r) =>
      `| \`${r.rule}\` | ${r.findings} | ${r.files.size} | ${r.place} | ${r.how} | ${r.risk} |`
  ),
  '',
  '## Legacy-list candidates',
  '',
  legacy.length === 0
    ? `No file has ${LEGACY}+ tier-1 findings after placement: no legacy list needed.`
    : `Files with ${LEGACY}+ tier-1 findings after placement. List one in LEGACY_CHANGED_LINES_ONLY only if any edit would otherwise force a rewrite:\n\n${legacy.map(([f, n]) => `- \`${f}\`: ${n}`).join('\n')}`,
  '',
]
const report = lines
  .filter((l, i) => l !== '' || lines[i - 1] !== '')
  .join('\n')
if (OUT === undefined) {
  console.log(report)
} else {
  mkdirSync(path.dirname(path.join(ROOT, OUT)), { recursive: true })
  writeFileSync(path.join(ROOT, OUT), report)
  console.log(`assessment written to ${OUT}`)
}
