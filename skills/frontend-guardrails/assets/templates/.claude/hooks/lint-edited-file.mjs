#!/usr/bin/env node
// PostToolUse: format the edited file, then apply the commit gate to it alone
// (scripts/lint-changed.mjs, vs HEAD). Exit 2 sends blocking findings to Claude.
import path from 'node:path'
import {
  formatFinding,
  GATE_HELP,
  lintChanged,
} from '../../scripts/lint-changed.mjs'
import { ROOT, runTool, toRepoPath } from '../../scripts/lib/tools.mjs'
import { readHookInput } from './hook-input.mjs'

const BIOME_EXT = /\.(ts|tsx|js|mjs|cjs|css|json|jsonc)$/

const input = await readHookInput()
const raw = input?.tool_input?.file_path
if (!raw) process.exit(0)

const rel = toRepoPath(path.resolve(input.cwd ?? ROOT, raw))
// Still absolute after toRepoPath means the file is outside this repo.
if (/^([a-zA-Z]:)?\//.test(rel)) process.exit(0)
if (!BIOME_EXT.test(rel)) process.exit(0)

// Formatting and import order only; lint findings are judged by the gate below.
runTool('biome', [
  'check',
  '--write',
  '--linter-enabled=false',
  '--no-errors-on-unmatched',
  '--files-ignore-unknown=true',
  rel,
])

let result
try {
  result = lintChanged({ files: [rel] })
} catch (e) {
  process.stderr.write(`lint-edited-file: ${e.message}\n`)
  process.exit(1)
}
if (result.blocking.length === 0) process.exit(0)
const lines = result.blocking.map(formatFinding)
const shown = lines.slice(0, 40)
if (lines.length > shown.length) {
  shown.push(`... and ${lines.length - shown.length} more`)
}
process.stderr.write(`${shown.join('\n')}\n${GATE_HELP}\n`)
process.exit(2)
