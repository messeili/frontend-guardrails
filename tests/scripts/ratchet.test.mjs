import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { makeRepo } from './fixture.mjs'

const baseline = (repo) =>
  JSON.parse(readFileSync(path.join(repo.root, 'lint-baseline.json'), 'utf8'))

describe('lint-ratchet', { concurrency: false }, () => {
  const repo = makeRepo()
  repo.write('src/utils/math.ts', 'export const total = (a: number, b: number): number => a + b\n')
  repo.commit()

  it('writes a baseline and passes when nothing changed', () => {
    const w = repo.node('scripts/lint-ratchet.mjs', '--update')
    assert.equal(w.status, 0, w.out)
    repo.commit('chore: baseline')
    const r = repo.node('scripts/lint-ratchet.mjs')
    assert.equal(r.status, 0, r.out)
  })

  it('fails when a count goes up, and refuses to raise the baseline', () => {
    repo.write('src/utils/fallback.ts', 'export const f = (x: number | undefined): number => x ?? 0\n')
    repo.git('add', '-A')
    const r = repo.node('scripts/lint-ratchet.mjs')
    assert.equal(r.status, 1, r.out)
    assert.match(r.out, /no-literal-fallback/)
    const u = repo.node('scripts/lint-ratchet.mjs', '--update')
    assert.equal(u.status, 1, u.out)
    assert.match(u.out, /refusing to raise/)
  })

  it('counts suppression comments and fatal parse errors', () => {
    repo.write('src/utils/quiet.ts', '// eslint-disable-next-line\nexport const q = 1\n// @ts-ignore\nexport const r = 2\n')
    repo.write('src/utils/broken.ts', 'export const broken = (\n')
    repo.git('add', '-A')
    const u = repo.node('scripts/lint-ratchet.mjs', '--update', '--allow-raise')
    assert.equal(u.status, 0, u.out)
    const b = baseline(repo)
    assert.equal(b['suppressions:eslint-disable'], 1)
    assert.equal(b['suppressions:ts-ignore'], 1)
    assert.ok(b['eslint:fatal'] >= 1, JSON.stringify(b))
  })

  it('--against fails when the committed baseline is higher than the base', () => {
    repo.commit('chore: raise')
    const r = repo.node('scripts/lint-ratchet.mjs', '--against', 'HEAD~1')
    assert.equal(r.status, 1, r.out)
    assert.match(r.out, /higher than on HEAD~1/)
    const same = repo.node('scripts/lint-ratchet.mjs', '--against', 'HEAD')
    assert.equal(same.status, 0, same.out)
  })
})
