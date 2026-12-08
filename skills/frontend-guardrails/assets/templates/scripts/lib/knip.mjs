// Knip helpers shared by lint-ratchet (counts) and lint-changed (changed-line gate).
import { runTool, toRepoPath } from './tools.mjs'

/** Issue types knip reports against package.json or imports, not a code line. */
export const DEPENDENCY_TYPES = new Set([
  'dependencies',
  'devDependencies',
  'optionalPeerDependencies',
  'unlisted',
  'binaries',
  'unresolved',
  'catalog',
])

/** Run knip once with the JSON reporter; throws on a crash or bad config. */
export function runKnip() {
  const r = runTool('knip', [
    '--reporter',
    'json',
    '--no-progress',
    '--no-config-hints',
  ])
  // 0 = clean, 1 = findings. Anything else is a crash or bad config.
  if (r.status !== 0 && r.status !== 1) {
    throw new Error(`knip exited ${r.status}\n${r.stderr}`)
  }
  const json = r.stdout.trim().split(/\r?\n/).at(-1)
  if (!json) {
    throw new Error(`knip produced no JSON output\n${r.stderr}`)
  }
  return JSON.parse(json)
}

/** One finding per entry of a row's issue list; nested members get a Parent. prefix. */
function rowFindings(type, file, value) {
  if (type === 'duplicates') {
    // One finding per duplicate group; any alias line counts as its line.
    return value.map((group) => ({
      type,
      file,
      line: group.map((s) => s.line ?? 0),
      name: group.map((s) => s.name).join(' = '),
    }))
  }
  if (Array.isArray(value)) {
    return value.map((s) => ({ type, file, line: s.line ?? 0, name: s.name }))
  }
  // enumMembers / classMembers: { Parent: [member, ...] }
  return Object.entries(value ?? {}).flatMap(([parent, members]) =>
    members.map((s) => ({
      type,
      file,
      line: s.line ?? 0,
      name: `${parent}.${s.name}`,
    }))
  )
}

/** Flatten knip's JSON into [{ type, file, line, name }], one per finding. */
export function knipIssues(report) {
  // Knip prints POSIX paths; normalise anyway so Windows output matches git's.
  // Knip 5 lists unused files at the top level; knip 6+ puts them in each
  // row's `files` list, which the row loop below already handles.
  const unusedFiles = (report.files ?? []).map((file) => ({
    type: 'files',
    file: toRepoPath(file),
    line: 0,
    name: file,
  }))
  const rest = report.issues.flatMap((row) =>
    Object.entries(row)
      .filter(([type]) => type !== 'file' && type !== 'owners')
      .flatMap(([type, value]) =>
        rowFindings(type, toRepoPath(row.file), value)
      )
  )
  return [...unusedFiles, ...rest]
}

/** Count findings per type as `knip:<type>` keys for lint-baseline.json. */
export function knipCounts(issues) {
  const counts = {}
  for (const x of issues) {
    const k = `knip:${x.type}`
    counts[k] = (counts[k] ?? 0) + 1
  }
  return counts
}
