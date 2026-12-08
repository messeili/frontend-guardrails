#!/usr/bin/env node
// PreToolUse: src/index.css is the only stylesheet. Exit 2 blocks the edit and tells Claude why.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { isMain, ROOT } from '../../scripts/lib/tools.mjs'
import { readHookInput } from './hook-input.mjs'

const ENTRY = 'src/index.css'
// Pre-existing component stylesheets, being migrated to Tailwind. They may be
// edited (or emptied) but no file may join this list.
// Optional: stylesheets outside git that may still be edited (repo-relative).
// Committed stylesheets are allowed automatically.
const LEGACY = new Set([])

const RULES =
  'Style with Tailwind utilities in className (cn()/cva for variants, dark: and logical ms-/me-/ps-/pe- classes). Colors come from theme tokens in src/index.css. See AGENTS.md > Styling.'

const STYLESHEET = /\.(css|pcss|postcss|scss|sass|less|styl)$/i
const HEX = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/
const COLOR_FN = /\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/
const TOKEN_SELECTOR = /^(:root|\.dark)$|^@theme\b/

/** True when every selector in a block (`:root, .dark`) is a token block. */
const isTokenBlock = (selector) =>
  selector.split(',').every((s) => TOKEN_SELECTOR.test(s.trim()))

const isColor = (text) =>
  HEX.test(text) || (COLOR_FN.test(text) && !/var\(--/.test(text))

/** Count color literals that sit outside :root / .dark / @theme token blocks. */
export function colorsOutsideTokens(css) {
  const stack = []
  let count = 0
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '')
  for (const line of noComments.split(/\r?\n/)) {
    const parts = line.split(/([{}])/)
    parts.forEach((part, i) => {
      if (part === '{') return
      if (part === '}') {
        stack.pop()
        return
      }
      // Text right before `{` is a selector; anything else is declarations.
      if (parts[i + 1] === '{') {
        stack.push(part.trim())
      } else if (!stack.some(isTokenBlock) && isColor(part)) {
        count++
      }
    })
  }
  return count
}

/**
 * Path from the `src/` folder of whichever checkout holds the file (this repo,
 * another worktree, .claude/worktrees/*), or null outside any src/ folder.
 */
function srcPath(abs, win = process.platform === 'win32') {
  // Windows paths are case-insensitive: compare them lower-cased.
  const slashed = abs.replaceAll('\\', '/')
  const fwd = win ? slashed.toLowerCase() : slashed
  if (fwd.includes('/node_modules/')) return null
  const starts = [...fwd.matchAll(/(^|\/)src\//g)].map(
    (m) => m.index + m[1].length
  )
  if (starts.length === 0) return null
  const root = starts.find((i) => existsSync(`${fwd.slice(0, i)}package.json`))
  return fwd.slice(root ?? starts.at(-1))
}

/** File text after the tool call, or null when it cannot be worked out. */
function contentAfter(abs, toolInput) {
  if (typeof toolInput.content === 'string') return toolInput.content
  if (!existsSync(abs)) return null
  let text = readFileSync(abs, 'utf8')
  const edits = Array.isArray(toolInput.edits) ? toolInput.edits : [toolInput]
  for (const e of edits) {
    if (typeof e.old_string !== 'string' || typeof e.new_string !== 'string') {
      return null
    }
    text = e.replace_all
      ? text.split(e.old_string).join(e.new_string)
      : text.replace(e.old_string, () => e.new_string)
  }
  return text
}

/** True when the file exists in HEAD of the checkout that holds it. */
function isCommitted(abs) {
  const r = spawnSync(
    'git',
    ['ls-files', '--error-unmatch', path.basename(abs)],
    {
      cwd: path.dirname(abs),
      windowsHide: true,
    }
  )
  return r.status === 0
}

/** Reason to block the edit, or null to let it through. */
export function blockReason(abs, toolInput) {
  const rel = srcPath(abs)
  if (!rel || !STYLESHEET.test(rel)) return null
  if (LEGACY.has(rel)) return null
  // Existing stylesheets (committed before the guardrails) may be edited or
  // emptied; only new ones are refused.
  if (rel !== ENTRY && isCommitted(abs)) return null
  if (rel !== ENTRY) {
    return `Blocked: ${rel} would add a stylesheet. src/index.css is the only stylesheet. ${RULES}`
  }
  const after = contentAfter(abs, toolInput)
  if (after === null) return null
  const before = existsSync(abs) ? readFileSync(abs, 'utf8') : ''
  if (colorsOutsideTokens(after) > colorsOutsideTokens(before)) {
    return `Blocked: this edit adds a hard-coded color to src/index.css outside the :root / .dark / @theme token blocks. Define a token there and use it (bg-<token>, var(--<token>)). ${RULES}`
  }
  return null
}

// Run as a hook only when executed directly, so tests can import the helpers.
if (isMain(import.meta.url)) {
  const input = await readHookInput()
  const raw = input?.tool_input?.file_path
  if (!raw) process.exit(0)
  const abs = path.resolve(input.cwd ?? ROOT, raw)
  const reason = blockReason(abs, input.tool_input)
  if (reason) {
    process.stderr.write(`${reason}\n`)
    process.exit(2)
  }
  process.exit(0)
}
