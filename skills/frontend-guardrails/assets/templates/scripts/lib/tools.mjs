// Runs Biome, ESLint and Knip through Node, not .cmd shims, so scripts and hooks work on Windows.
import { spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** Absolute path of the repo root (this file lives in scripts/lib). */
export const ROOT = path.resolve(import.meta.dirname, '..', '..')

const BINS = {
  biome: path.join(ROOT, 'node_modules', '@biomejs', 'biome', 'bin', 'biome'),
  eslint: path.join(ROOT, 'node_modules', 'eslint', 'bin', 'eslint.js'),
  knip: path.join(ROOT, 'node_modules', 'knip', 'bin', 'knip.js'),
  tsc: path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc'),
}

// Windows caps a command line at 32,767 chars; stay well under it.
const MAX_ARGS_CHARS = 16_000

/** Split a file list into chunks whose joined length stays under the limit. */
export function chunkFiles(files, max = MAX_ARGS_CHARS) {
  const chunks = []
  let current = []
  let size = 0
  for (const f of files) {
    if (current.length > 0 && size + f.length + 1 > max) {
      chunks.push(current)
      current = []
      size = 0
    }
    current.push(f)
    size += f.length + 1
  }
  if (current.length > 0) {
    chunks.push(current)
  }
  return chunks
}

/** Turn any tool-reported path (C:\repo\src\a.ts) into git's form (src/a.ts). */
export function toRepoPath(p, root = ROOT) {
  const fwd = (s) => s.replaceAll('\\', '/')
  const file = fwd(p)
  const base = fwd(root).replace(/\/$/, '')
  const isAbs = /^([a-zA-Z]:)?\//.test(file)
  if (!isAbs) {
    return file.replace(/^\.\//, '')
  }
  // Drive letters differ in case between tools on Windows.
  if (file.toLowerCase().startsWith(`${base.toLowerCase()}/`)) {
    return file.slice(base.length + 1)
  }
  return file
}

/** Same file? Separators are normalised; Windows paths compare case-insensitively. */
export function samePath(a, b, win = process.platform === 'win32') {
  const norm = (p) => {
    const fwd = p.replaceAll('\\', '/')
    return win ? fwd.toLowerCase() : fwd
  }
  return norm(a) === norm(b)
}

/**
 * True when the module at `metaUrl` is the script Node was started with.
 * Compares real paths: Node resolves symlinks for import.meta.url but not for
 * argv[1] (macOS /var -> /private/var, symlinked checkouts), and a false
 * negative here would make a gate exit 0 without checking anything.
 */
export function isMain(metaUrl) {
  const argv1 = process.argv[1]
  if (!argv1) {
    return false
  }
  const real = (p) => {
    try {
      return realpathSync(p)
    } catch {
      return p
    }
  }
  return samePath(real(fileURLToPath(metaUrl)), real(path.resolve(argv1)))
}

/** Run a lint tool with the current Node binary; throws if it cannot start. */
export function runTool(tool, args, { cwd = ROOT } = {}) {
  const r = spawnSync(process.execPath, [BINS[tool], ...args], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    windowsHide: true,
  })
  if (r.error) {
    throw new Error(`${tool} failed to start: ${r.error.message}`)
  }
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' }
}
