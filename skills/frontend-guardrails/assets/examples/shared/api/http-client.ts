import axios, {
  type AxiosError,
  AxiosHeaders,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios'
import { session } from '@/shared/api/session'
import { env } from '@/shared/config/env'
import i18n from '@/shared/i18n'

// ADAPT: endpoints that must never trigger a token refresh.
const NO_REFRESH = ['/auth/login', '/auth/refresh']

const AXIOS_INSTANCE = axios.create({ baseURL: env.API_BASE_URL })

type Retryable = InternalAxiosRequestConfig & { _retried?: boolean }

let refreshing: Promise<string> | undefined

/** One refresh call shared by every request that got a 401 meanwhile. */
function refreshAccessToken(): Promise<string> {
  refreshing ??= axios
    .post<{ accessToken: string; refreshToken: string }>(
      `${env.API_BASE_URL}/auth/refresh`,
      { refreshToken: session.getRefreshToken() }
    )
    .then(({ data }) => {
      session.setTokens(data.accessToken, data.refreshToken)
      return data.accessToken
    })
    .finally(() => {
      refreshing = undefined
    })
  return refreshing
}

AXIOS_INSTANCE.interceptors.request.use((config) => {
  const headers = AxiosHeaders.from(config.headers)
  const token = session.getAccessToken()
  if (token !== undefined) {
    headers.set('Authorization', `Bearer ${token}`)
  }
  headers.set('Accept-Language', i18n.language)
  config.headers = headers
  return config
})

AXIOS_INSTANCE.interceptors.response.use(
  undefined,
  async (error: AxiosError) => {
    const original = error.config as Retryable | undefined
    const skip = NO_REFRESH.some(
      (path) => original?.url?.includes(path) === true
    )
    if (
      error.response?.status !== 401 ||
      original === undefined ||
      original._retried === true ||
      skip
    ) {
      throw error
    }
    original._retried = true
    try {
      const token = await refreshAccessToken()
      original.headers.set('Authorization', `Bearer ${token}`)
      return AXIOS_INSTANCE(original)
    } catch {
      session.clear()
      window.location.assign('/sign-in')
      throw error
    }
  }
)

/** Orval mutator: every generated and manual hook calls the API through this. */
export function httpClient<T>(
  config: AxiosRequestConfig,
  options?: AxiosRequestConfig
): Promise<T> {
  return AXIOS_INSTANCE({ ...config, ...options }).then(({ data }) => data as T)
}
