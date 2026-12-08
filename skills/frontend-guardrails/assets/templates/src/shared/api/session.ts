// The only module that touches web storage (project/no-direct-web-storage).
// Per-tab bearer session. The backend issues both tokens on each refresh.
const ACCESS = 'session.accessToken'
const REFRESH = 'session.refreshToken'

/** Stored value, or undefined when the key is not set. */
function read(key: string): string | undefined {
  const value = sessionStorage.getItem(key)
  return typeof value === 'string' ? value : undefined
}

interface Tokens {
  accessToken: string
  refreshToken: string
}

let generation = 0
let refreshing: Promise<string> | undefined

function store(access: string, refresh: string) {
  sessionStorage.setItem(ACCESS, access)
  sessionStorage.setItem(REFRESH, refresh)
}

/** Auth tokens for the current tab. */
export const session = {
  getGeneration: () => generation,
  getAccessToken: () => read(ACCESS),
  getRefreshToken: () => read(REFRESH),
  setTokens(access: string, refresh: string) {
    generation++
    refreshing = undefined
    store(access, refresh)
  },
  refresh(exchange: (token: string) => Promise<Tokens>): Promise<string> {
    const token = read(REFRESH)
    if (token === undefined) {
      return Promise.reject(new Error('No active session'))
    }
    const started = generation
    refreshing ??= exchange(token)
      .then(({ accessToken, refreshToken }) => {
        if (started !== generation) {
          throw new Error('Session changed during refresh')
        }
        store(accessToken, refreshToken)
        return accessToken
      })
      .finally(() => {
        if (started === generation) {
          refreshing = undefined
        }
      })
    return refreshing
  },
  clear() {
    generation++
    refreshing = undefined
    sessionStorage.removeItem(ACCESS)
    sessionStorage.removeItem(REFRESH)
  },
}
