import { afterEach, describe, expect, it } from 'vitest'
import { session } from '@/shared/api/session'

describe('session', () => {
  afterEach(() => session.clear())

  it('has no tokens until they are set', () => {
    expect(session.getAccessToken()).toBeUndefined()
    expect(session.getRefreshToken()).toBeUndefined()
  })

  it('keeps the tab signed out when a pending refresh succeeds', async () => {
    session.setTokens('access', 'refresh')
    const pending = session.refresh(async () => ({
      accessToken: 'late',
      refreshToken: 'late-refresh',
    }))
    session.clear()
    await expect(pending).rejects.toThrow('Session changed')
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
