import 'i18next'
import type en from '@/i18n/locales/en.json'

// Typed keys: an unknown literal key in t() is a tsc error. ADAPT: the
// reference locale file.
declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof en }
  }
}
