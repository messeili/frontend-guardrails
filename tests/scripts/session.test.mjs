import assert from 'node:assert/strict'
import { it } from 'node:test'
import { session } from '../../skills/frontend-guardrails/assets/templates/src/shared/api/session.ts'

it('isolates pending refreshes across sign-out and sign-in', async (t) => {
  const values = new Map()
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
  })
  t.after(() => { delete globalThis.sessionStorage })

  session.setTokens('a', 'r')
  const first = Promise.withResolvers()
  const stale = session.refresh(() => first.promise)
  session.clear()
  first.resolve({ accessToken: 'late', refreshToken: 'old' })
  await assert.rejects(stale, /Session changed/)
  assert.equal(session.getAccessToken(), undefined)
  assert.equal(session.getRefreshToken(), undefined)

  session.setTokens('a2', 'r2')
  const second = Promise.withResolvers()
  const previous = session.refresh(() => second.promise)
  session.setTokens('a3', 'r3')
  const third = Promise.withResolvers()
  const current = session.refresh((token) => {
    assert.equal(token, 'r3')
    return third.promise
  })
  second.resolve({ accessToken: 'late', refreshToken: 'old' })
  await assert.rejects(previous, /Session changed/)
  assert.equal(session.getAccessToken(), 'a3')
  assert.equal(session.refresh(() => assert.fail('duplicate refresh')), current)
  third.resolve({ accessToken: 'a4', refreshToken: 'r4' })
  assert.equal(await current, 'a4')
  assert.equal(session.getRefreshToken(), 'r4')
})
