import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { makeRepo } from './fixture.mjs'

const CLEAN = 'export const total = (a: number, b: number): number => a + b\n'
const INLINE_STYLE =
  "export function Box() {\n  return <div style={{ color: 'red' }} />\n}\n"
// project/no-literal-fallback is tier 2 (changed lines only).
const TIER2_LINE = 'export const pick = (x: number | undefined): number => x ?? 0\n'
// project/no-direct-web-storage is tier 1 (whole touched file).
const TIER1_LINE = "export const token = (): string | null => localStorage.getItem('t')\n"

const staged = (repo) => {
  repo.git('add', '-A')
  return repo.node('scripts/lint-changed.mjs', '--staged')
}

describe('lint-changed --staged', () => {
  it('gates the first commit (no HEAD yet)', () => {
    const repo = makeRepo()
    repo.write('src/utils/math.ts', CLEAN)
    repo.write('src/shared/ui/box.tsx', INLINE_STYLE)
    repo.git('add', 'src/utils/math.ts')
    const clean = repo.node('scripts/lint-changed.mjs', '--staged')
    assert.equal(clean.status, 0, clean.out)
    repo.git('add', 'src/shared/ui/box.tsx')
    const dirty = repo.node('scripts/lint-changed.mjs', '--staged')
    assert.equal(dirty.status, 1, dirty.out)
    assert.match(dirty.out, /no-inline-styles/)
  })

  it('blocks every finding in a new file', () => {
    const repo = makeRepo()
    repo.write('src/utils/math.ts', CLEAN)
    repo.commit()
    repo.write('src/shared/ui/box.tsx', INLINE_STYLE)
    const r = staged(repo)
    assert.equal(r.status, 1, r.out)
    assert.match(r.out, /project\/no-inline-styles/)
    assert.match(r.out, /new file/)
  })

  it('tier 2 counts only changed lines; tier 1 counts the whole touched file', () => {
    const repo = makeRepo()
    repo.write('src/utils/pick.ts', `${TIER2_LINE}\nexport const a = 1\n`)
    repo.write('src/utils/token.ts', `${TIER1_LINE}\nexport const b = 1\n`)
    repo.commit()

    repo.write('src/utils/pick.ts', `${TIER2_LINE}\nexport const a = 2\n`)
    const untouched = staged(repo)
    assert.equal(untouched.status, 0, untouched.out)

    repo.write('src/utils/pick.ts', `${TIER2_LINE.replace('?? 0', '?? 1')}\nexport const a = 2\n`)
    const changed = staged(repo)
    assert.equal(changed.status, 1, changed.out)
    assert.match(changed.out, /changed line/)

    repo.git('reset', '-q', '--hard')
    repo.write('src/utils/token.ts', `${TIER1_LINE}\nexport const b = 2\n`)
    const touched = staged(repo)
    assert.equal(touched.status, 1, touched.out)
    assert.match(touched.out, /touched file/)
  })

  it('legacy-listed files are gated on changed lines only', () => {
    const repo = makeRepo()
    const gate = path.join(repo.root, 'scripts/lint-changed.mjs')
    const text = readFileSync(gate, 'utf8').replace(
      'const LEGACY_CHANGED_LINES_ONLY = {',
      "const LEGACY_CHANGED_LINES_ONLY = {\n  'src/utils/token.ts': 'test',"
    )
    writeFileSync(gate, text)
    repo.write('src/utils/token.ts', `${TIER1_LINE}\nexport const b = 1\n`)
    repo.commit()
    repo.write('src/utils/token.ts', `${TIER1_LINE}\nexport const b = 2\n`)
    const r = staged(repo)
    assert.equal(r.status, 0, r.out)
  })

  it('lints a pure rename (the file may fall under other rules)', () => {
    const repo = makeRepo()
    repo.write('src/features/a/hooks/use-flag.ts', "import { useState } from 'react'\n\nexport const useFlag = () => useState(false)\n")
    repo.commit()
    repo.mv('src/features/a/hooks/use-flag.ts', 'src/features/a/domain/flag.ts')
    const r = repo.node('scripts/lint-changed.mjs', '--staged')
    assert.equal(r.status, 1, r.out)
    assert.match(r.out, /pure-module-imports/)
  })

  it('lints files whose name contains a space', () => {
    const repo = makeRepo()
    repo.write('src/utils/math.ts', CLEAN)
    repo.commit()
    repo.write('src/utils/my token.ts', TIER1_LINE)
    const r = staged(repo)
    assert.equal(r.status, 1, r.out)
    assert.match(r.out, /my token\.ts/)
  })

  it('blocks a file ESLint cannot parse', () => {
    const repo = makeRepo()
    repo.write('src/utils/math.ts', CLEAN)
    repo.commit()
    repo.write('src/utils/broken.ts', 'export const broken = (\n')
    const r = staged(repo)
    assert.equal(r.status, 1, r.out)
    assert.match(r.out, /broken\.ts/)
  })

  it('works when the frontend is a subfolder of the git repo', () => {
    const repo = makeRepo({ sub: 'frontend' })
    repo.write('src/utils/math.ts', CLEAN)
    repo.commit()
    repo.write('src/shared/ui/box.tsx', INLINE_STYLE)
    const r = staged(repo)
    assert.equal(r.status, 1, r.out)
    assert.match(r.out, /no-inline-styles/)
  })
})

describe('lint-changed --base', () => {
  it('compares with the configured base branch and blocks new findings', () => {
    const repo = makeRepo()
    repo.write('src/utils/math.ts', CLEAN)
    repo.commit()
    repo.git('switch', '-q', '-c', 'feat/x')
    repo.write('src/shared/ui/box.tsx', INLINE_STYLE)
    repo.commit('feat: box')
    const r = repo.node('scripts/lint-changed.mjs', '--base', '--no-knip')
    assert.equal(r.status, 1, r.out)
    assert.match(r.out, /no-inline-styles/)
  })

  it('passes a branch that only deletes files', () => {
    const repo = makeRepo()
    repo.write('src/utils/math.ts', CLEAN)
    repo.write('src/utils/old.ts', CLEAN)
    repo.commit()
    repo.git('switch', '-q', '-c', 'chore/cleanup')
    repo.git('rm', '-q', 'src/utils/old.ts')
    repo.commit('chore: remove old')
    const r = repo.node('scripts/lint-changed.mjs', '--base', '--no-knip')
    assert.equal(r.status, 0, r.out)
  })

  it('gates everything when no base branch exists yet', () => {
    const repo = makeRepo()
    repo.git('switch', '-q', '-c', 'feat/first')
    repo.write('src/shared/ui/box.tsx', INLINE_STYLE)
    repo.commit('feat: box')
    const r = repo.node('scripts/lint-changed.mjs', '--base', '--no-knip')
    assert.equal(r.status, 1, r.out)
    assert.match(r.out, /new file/)
  })
})
