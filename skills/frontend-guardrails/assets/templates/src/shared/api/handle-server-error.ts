import { isAxiosError } from 'axios'
import { toast } from 'sonner'
import i18n from '@/shared/i18n'

/** ADAPT: the backend's error body. */
interface ApiErrorBody {
  message?: string
}

/** Message from the API body when it sent a readable one. */
function apiMessage(error: unknown): string | undefined {
  if (!isAxiosError<ApiErrorBody>(error)) {
    return undefined
  }
  const message = error.response?.data?.message?.trim()
  return message === '' ? undefined : message
}

/** Global mutation error handler (see queryInstance.ts): one toast per failure. */
export function handleServerError(error: unknown): void {
  toast.error(apiMessage(error) ?? i18n.t('common.errors.generic'))
}
