// The only module that touches web storage (project/no-direct-web-storage).
// ADAPT: sessionStorage (per tab) or localStorage (shared across tabs).
const ACCESS = 'session.accessToken'
const REFRESH = 'session.refreshToken'

/** Stored value, or undefined when the key is not set. */
function read(key: string): string | undefined {
  const value = sessionStorage.getItem(key)
  return typeof value === 'string' ? value : undefined
}

/** Auth tokens for the current tab. */
export const session = {
  getAccessToken: () => read(ACCESS),
  getRefreshToken: () => read(REFRESH),
  setTokens(access: string, refresh: string) {
    sessionStorage.setItem(ACCESS, access)
    sessionStorage.setItem(REFRESH, refresh)
  },
  clear() {
    sessionStorage.removeItem(ACCESS)
    sessionStorage.removeItem(REFRESH)
  },
}
