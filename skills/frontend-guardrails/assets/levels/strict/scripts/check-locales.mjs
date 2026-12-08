#!/usr/bin/env node
// i18n catalogue checks (AGENTS.md > i18n keys):
// - every locale file has exactly the keys of the reference locale, none empty;
// - every literal key used in code (t('a.b'), i18n.t('a.b'), i18nKey='a.b')
//   exists in the reference locale (plural base keys count via _one/_other).
// Unused keys are reported, not failed: keys can be built from Record maps.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { ROOT } from './lib/tools.mjs'

const LOCALES = path.join(ROOT, 'src/shared/i18n/locales') // ADAPT
const REFERENCE = 'en.json' // ADAPT
const PLURAL = /_(zero|one|two|few|many|other)$/
const USE =
  /(?:\bt|i18n\.t)\(\s*['"`]([\w.-]+)['"`]|i18nKey=\{?['"`]([\w.-]+)['"`]/g

/** Flattens nested catalogue objects into dot-path keys. */
function flatten(obj, prefix = '', out = new Map()) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (v !== null && typeof v === 'object') {
      flatten(v, key, out)
    } else {
      out.set(key, v)
    }
  }
  return out
}

const load = (file) =>
  flatten(JSON.parse(readFileSync(path.join(LOCALES, file), 'utf8')))

function* sourceFiles(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (e.name !== 'generated' && e.name !== 'node_modules') {
        yield* sourceFiles(p)
      }
    } else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\./.test(e.name)) {
      yield p
    }
  }
}

const errors = []
const ref = load(REFERENCE)
const refKeys = new Set(ref.keys())
const baseKeys = new Set([...refKeys].map((k) => k.replace(PLURAL, '')))

for (const file of readdirSync(LOCALES).filter((f) => f.endsWith('.json'))) {
  const cat = load(file)
  for (const [k, v] of cat) {
    if (typeof v !== 'string' || v.trim() === '') {
      errors.push(`${file}: "${k}" is empty`)
    }
    if (file !== REFERENCE && !refKeys.has(k)) {
      errors.push(`${file}: "${k}" is not in ${REFERENCE}`)
    }
  }
  if (file !== REFERENCE) {
    for (const k of refKeys) {
      if (!cat.has(k)) {
        errors.push(`${file}: missing "${k}"`)
      }
    }
  }
}

const used = new Set()
for (const file of sourceFiles(path.join(ROOT, 'src'))) {
  const text = readFileSync(file, 'utf8')
  for (const m of text.matchAll(USE)) {
    const key = m[1] ?? m[2]
    used.add(key)
    if (!refKeys.has(key) && !baseKeys.has(key)) {
      errors.push(
        `${path.relative(ROOT, file)}: key "${key}" is not in ${REFERENCE}`
      )
    }
  }
}

const unused = [...baseKeys].filter((k) => !used.has(k)).length
if (errors.length > 0) {
  console.error(`locale check failed:\n  ${errors.join('\n  ')}`)
  process.exit(1)
}
console.log(
  `locales ok: ${refKeys.size} keys; ${unused} not referenced by a literal key (check Record maps before deleting)`
)
