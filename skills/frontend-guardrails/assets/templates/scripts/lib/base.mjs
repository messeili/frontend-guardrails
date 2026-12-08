// Base branch for changed-lines checks. One setting for every script and hook:
// package.json "guardrails": { "baseBranch": "develop" } (ADAPT).
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { ROOT } from './tools.mjs'

/** Branch name from package.json, default `develop`. */
function baseBranch() {
  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
  return pkg.guardrails?.baseBranch ?? 'develop'
}

const exists = (ref) =>
  spawnSync('git', ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], {
    cwd: ROOT,
    windowsHide: true,
  }).status === 0

/**
 * Ref to compare against: `origin/<base>`, else the local branch, else null
 * (a repo whose base branch was never pushed or created).
 */
export function baseRef(branch = baseBranch()) {
  for (const ref of [`origin/${branch}`, branch]) {
    if (exists(ref)) {
      return ref
    }
  }
  return null
}
