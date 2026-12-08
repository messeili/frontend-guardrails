import type { FieldError as RhfFieldError } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { FieldError } from '@/shared/ui/primitives/field'
import type { TranslationKey } from '@/shared/types/i18n'

interface FormErrorProps {
  error: RhfFieldError | undefined
}

/**
 * The one place validation messages are translated: Zod schemas carry keys
 * ('tasks.form.titleRequired'), this renders t(key) under the field. A message
 * that is not a key (a server message set with setError) renders as is.
 * Renders nothing when the field is valid.
 */
export function FormError({ error }: FormErrorProps) {
  const { t, i18n } = useTranslation()
  const isKey = (value: string): value is TranslationKey => i18n.exists(value)
  const message = error?.message
  const text =
    typeof message === 'string' && isKey(message) ? t(message) : message
  return <FieldError errors={[{ message: text }]} />
}
