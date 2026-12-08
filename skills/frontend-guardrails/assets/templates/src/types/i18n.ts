import type { ParseKeys } from 'i18next'

/**
 * Any key of the reference catalogue. With typed keys on (src/i18n/i18next.d.ts),
 * label maps in model/ use Record<Union, TranslationKey>, so a typo fails tsc.
 * Lives outside src/i18n so pure modules can import the type.
 */
export type TranslationKey = ParseKeys
