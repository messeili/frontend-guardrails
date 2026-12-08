import assert from 'node:assert/strict'
import path from 'node:path'
import { describe, it } from 'node:test'
import { pathToFileURL } from 'node:url'
import { TEMPLATES } from '../helpers.mjs'
import { makeRepo, run } from './fixture.mjs'

const hook = (name) =>
  import(pathToFileURL(path.join(TEMPLATES, '.claude/hooks', name)).href)

// Attribution phrases are assembled at runtime so this file itself never
// contains them (agent hooks scan commands and files for them).
const co = ['Co', 'Authored', 'By'].join('-')
const generated = ['Generated', 'with'].join(' ')
const bot = String.fromCodePoint(0x1f916)

describe('block-ai-attribution', async () => {
  const { isBlocked } = await hook('block-ai-attribution.mjs')
  it('blocks AI attribution in commit and PR commands', () => {
    assert.equal(isBlocked(`git commit -m "fix: x\n\n${co}: Claude <a@b.c>"`), true)
    assert.equal(isBlocked(`gh pr create --body "${generated} [Claude Code](x)"`), true)
    assert.equal(isBlocked(`git commit -m "feat: x ${bot}"`), true)
  })
  it('allows normal commits and naming tools in plain text', () => {
    assert.equal(isBlocked('git commit -m "fix: handle Claude API timeouts"'), false)
    assert.equal(isBlocked(`echo "${co}: Claude"`), false)
    assert.equal(isBlocked(`git commit -m "x\n\n${co}: Jane <j@x.y>"`), false)
  })
})

describe('block-custom-css', async () => {
  const { blockReason, colorsOutsideTokens } = await hook('block-custom-css.mjs')
  it('counts color literals outside token blocks only', () => {
    assert.equal(colorsOutsideTokens(':root { --a: #fff; }\n.dark { --a: oklch(0 0 0); }'), 0)
    assert.equal(colorsOutsideTokens('.card { color: #ff0000; }'), 1)
    assert.equal(colorsOutsideTokens('.card { color: rgb(from var(--a) r g b); }'), 0)
  })
  it('refuses new stylesheets and new colors in the theme, allows committed files', () => {
    const repo = makeRepo()
    repo.write('src/legacy/old.css', 'a{}\n')
    repo.commit()
    const abs = (rel) => path.join(repo.root, rel)
    assert.match(blockReason(abs('src/features/a/new.css'), { content: 'a{}' }), /would add a stylesheet/)
    assert.equal(blockReason(abs('src/legacy/old.css'), { content: 'b{}' }), null)
    assert.match(
      blockReason(abs('src/index.css'), { content: '@import "tailwindcss";\n.x { color: #123456; }' }),
      /hard-coded color/
    )
    assert.equal(blockReason(abs('src/index.css'), { content: '@import "tailwindcss";\n:root { --brand: #123456; }' }), null)
  })
  it('exits 2 with the reason when run as a hook', () => {
    const repo = makeRepo()
    const input = JSON.stringify({ tool_input: { file_path: 'src/a.scss', content: 'a{}' }, cwd: repo.root })
    const r = run(repo.root, process.execPath, ['.claude/hooks/block-custom-css.mjs'], input)
    assert.equal(r.status, 2, r.out)
    assert.match(r.out, /would add a stylesheet/)
  })
})
