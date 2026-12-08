import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ESLint } from 'eslint'
import { config, file, guards, TEMPLATES } from '../helpers.mjs'

const eslint = new ESLint({ cwd: TEMPLATES, overrideConfigFile: file('eslint.config.js') })
const levelOf = (rules, id) => {
  const v = rules[id]
  return Array.isArray(v) ? v[0] : v
}

describe('eslint.config.js tiers', () => {
  it('sets every TIER_2 rule to warn and every other enabled rule to error', async () => {
    const { rules } = await eslint.calculateConfigForFile(file('src/features/tasks/ui/task-list.tsx'))
    for (const [id, value] of Object.entries(rules)) {
      const level = Array.isArray(value) ? value[0] : value
      if (level === 0 || level === 'off') {
        continue
      }
      const expected = config.TIER_2.has(id) ? 1 : 2
      assert.equal(level === 'warn' ? 1 : level === 'error' ? 2 : level, expected, id)
    }
  })

  it('applies the layer rules to the right folders', async () => {
    const at = (rel) => eslint.calculateConfigForFile(file(rel))
    const domain = await at('src/features/tasks/domain/task.ts')
    const sharedDomain = await at('src/domain/task/rules.ts')
    const ui = await at('src/features/tasks/ui/task-row.tsx')
    const page = await at('src/pages/tasks-page.tsx')
    const hook = await at('src/features/tasks/hooks/use-task-list.ts')
    const sharedUi = await at('src/shared/ui/page-states/empty-state.tsx')
    const api = await at('src/features/tasks/api/tasks.ts')
    assert.ok(levelOf(domain.rules, 'project/pure-module-imports'))
    assert.ok(levelOf(sharedDomain.rules, 'project/pure-module-imports'))
    assert.ok(levelOf(ui.rules, 'project/component-imports'))
    assert.ok(levelOf(page.rules, 'project/component-imports'))
    assert.ok(levelOf(ui.rules, 'project/no-null-checks-in-components'))
    assert.ok(levelOf(hook.rules, 'project/hook-imports'))
    assert.ok(levelOf(sharedUi.rules, 'project/ui-agnostic-imports'))
    assert.equal(sharedUi.rules['project/component-imports'], undefined)
    assert.ok(levelOf(domain.rules, 'project/layer-boundaries'))
    assert.equal(api.rules['project/http-client-imports'], undefined)
    assert.equal(levelOf(domain.rules, 'project/no-literal-fallback') ?? 0, 0)
  })

  it('registers every project rule it configures', async () => {
    const { rules } = await eslint.calculateConfigForFile(file('src/features/tasks/ui/task-list.tsx'))
    for (const id of Object.keys(rules).filter((r) => r.startsWith('project/'))) {
      assert.ok(guards.rules[id.slice(8)], id)
    }
  })
})
