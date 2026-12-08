/// <reference types="vite/client" />

import * as z from 'zod'

// ADAPT: one entry per VITE_* variable the app reads (name without the VITE_ prefix).
const EnvSchema = z.object({
  API_BASE_URL: z.string().url(),
  DEV: z.boolean(),
  PROD: z.boolean(),
})

/** Validates VITE_* variables once at startup; throws with the missing names. */
function createEnv() {
  const vars: Record<string, string> = {}
  for (const [key, value] of Object.entries(import.meta.env)) {
    if (key.startsWith('VITE_') && typeof value === 'string') {
      vars[key.slice('VITE_'.length)] = value
    }
  }
  const parsed = EnvSchema.safeParse({
    ...vars,
    DEV: import.meta.env.DEV,
    PROD: import.meta.env.PROD,
  })
  if (!parsed.success) {
    const missing = Object.entries(parsed.error.flatten().fieldErrors)
      .map(([name, errors]) => `- ${name}: ${errors?.join(', ')}`)
      .join('\n')
    throw new Error(`Invalid env. Missing or invalid variables:\n${missing}`)
  }
  return parsed.data
}

export const env = createEnv()
