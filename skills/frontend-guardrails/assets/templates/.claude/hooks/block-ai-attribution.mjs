#!/usr/bin/env node
// PreToolUse: deny commit/PR commands with AI attribution. Naming Claude or Anthropic is fine.
import { isMain } from '../../scripts/lib/tools.mjs'
import { readHookInput } from './hook-input.mjs'

const GIT_WRITE = /\bgit\s+(commit|merge|tag)\b|\bgh\s+pr\b|pull-?requests/i

const AI = String.raw`(claude|anthropic|copilot|cursor|codex|gemini|chatgpt|openai|devin|\[bot\]|\bai\b)`

/** Patterns that mark commit or PR text as AI-attributed. */
const ATTRIBUTION = [
  new RegExp(String.raw`co-authored-by:[^\n]*${AI}`, 'i'),
  new RegExp(String.raw`generated\s+(with|by)\s+\[?${AI}`, 'i'),
  /claude-session:/i,
  /claude\.ai\/(code\/)?(session|chat)/i,
  /\bsession_0[0-9A-Za-z]{20,}/,
  /noreply@anthropic\.com/i,
  /\u{1F916}/u,
]

/** True when a Bash command writes git history or a PR with AI attribution. */
export function isBlocked(command) {
  return GIT_WRITE.test(command) && ATTRIBUTION.some((re) => re.test(command))
}

// Run as a hook only when executed directly, so tests can import isBlocked.
if (isMain(import.meta.url)) {
  const input = await readHookInput()
  if (isBlocked(String(input?.tool_input?.command ?? ''))) {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'deny',
          permissionDecisionReason:
            'Commit and PR text must not carry AI attribution: no Co-Authored-By for an AI, no "Generated with" line, no Claude-Session or session links, no robot emoji (AGENTS.md > Git conventions).',
        },
      })
    )
  }
  process.exit(0)
}
