import type { ParseKeys } from 'i18next'

/**
 * Any key of the reference catalogue. With typed keys on (src/shared/i18n/i18next.d.ts),
 * label maps in domain/ use Record<Union, TranslationKey>, so a typo fails tsc.
 * Lives in shared/types so framework-free domain code can import the type.
 */
export type TranslationKey = ParseKeys
