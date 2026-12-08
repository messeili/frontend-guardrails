import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { makeRepo } from './fixture.mjs'

describe('check-stories', () => {
  it('fails a new shared component without a story, passes once it has one', () => {
    const repo = makeRepo()
    repo.write('src/shared/ui/old.tsx', 'export const Old = () => null\n')
    repo.commit()
    repo.git('switch', '-q', '-c', 'feat/card')
    repo.write('src/shared/ui/card.tsx', 'export const Card = () => null\n')
    repo.write('src/shared/ui/primitives/dialog.tsx', 'export const Dialog = () => null\n')
    repo.commit('feat: card')
    const missing = repo.node('scripts/check-stories.mjs', '--base')
    assert.equal(missing.status, 1, missing.out)
    assert.match(missing.out, /src\/shared\/ui\/card\.tsx/)
    assert.doesNotMatch(missing.out, /primitives\/dialog/)
    assert.doesNotMatch(missing.out, /old\.tsx/)

    repo.write('src/shared/ui/card.stories.tsx', 'export default {}\n')
    repo.commit('feat: card story')
    const ok = repo.node('scripts/check-stories.mjs', '--base')
    assert.equal(ok.status, 0, ok.out)
  })

  it('--all lists the whole backlog and never fails', () => {
    const repo = makeRepo()
    repo.write('src/shared/ui/old.tsx', 'export const Old = () => null\n')
    repo.commit()
    const r = repo.node('scripts/check-stories.mjs', '--all')
    assert.equal(r.status, 0, r.out)
    assert.match(r.out, /old\.tsx/)
  })
})

describe('check-locales', () => {
  const setup = (en, other, code) => {
    const repo = makeRepo()
    repo.write('src/shared/i18n/locales/en.json', JSON.stringify(en))
    repo.write('src/shared/i18n/locales/de.json', JSON.stringify(other))
    repo.write('src/features/a/keys.ts', code)
    return repo.node('scripts/check-locales.mjs')
  }
  const en = { common: { save: 'Save', count_one: 'one', count_other: 'many' } }

  it('passes matching catalogues and plural base keys', () => {
    const r = setup(en, { common: { save: 'Speichern', count_one: 'eins', count_other: 'viele' } }, "t('common.save'); t('common.count', { count })\n")
    assert.equal(r.status, 0, r.out)
  })

  it('fails missing, extra, empty and unknown keys', () => {
    const r = setup(en, { common: { save: '', extra: 'x' } }, "t('common.missing')\n")
    assert.equal(r.status, 1, r.out)
    assert.match(r.out, /"common.save" is empty/)
    assert.match(r.out, /"common.extra" is not in en.json/)
    assert.match(r.out, /missing "common.count_one"/)
    assert.match(r.out, /key "common.missing" is not in en.json/)
  })
})
