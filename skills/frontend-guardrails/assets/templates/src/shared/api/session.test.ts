import { afterEach, describe, expect, it } from 'vitest'
import { session } from '@/shared/api/session'

describe('session', () => {
  afterEach(() => session.clear())

  it('has no tokens until they are set', () => {
    expect(session.getAccessToken()).toBeUndefined()
    expect(session.getRefreshToken()).toBeUndefined()
  })

  it('stores and clears both tokens', () => {
    session.setTokens('a', 'r')
    expect(session.getAccessToken()).toBe('a')
    expect(session.getRefreshToken()).toBe('r')
    session.clear()
    expect(session.getAccessToken()).toBeUndefined()
  })
})
