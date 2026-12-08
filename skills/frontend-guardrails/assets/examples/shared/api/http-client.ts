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

type Retryable = InternalAxiosRequestConfig & {
  _retried?: boolean
  _session?: number
}

async function exchange(refreshToken: string) {
  const { data } = await axios.post<{ accessToken: string; refreshToken: string }>(
    `${env.API_BASE_URL}/auth/refresh`,
    { refreshToken }
  )
  return data
}

AXIOS_INSTANCE.interceptors.request.use((config: Retryable) => {
  config._session ??= session.getGeneration()
  if (config._session !== session.getGeneration()) {
    throw new Error('Session changed before request')
  }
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
      original._session !== session.getGeneration() ||
      skip
    ) {
      throw error
    }
    original._retried = true
    try {
      const token = await session.refresh(exchange)
      original.headers.set('Authorization', `Bearer ${token}`)
      return AXIOS_INSTANCE(original)
    } catch {
      if (original._session === session.getGeneration()) {
        session.clear()
        window.location.assign('/sign-in')
      }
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
