/**
 * Exhaustiveness check for a switch over a union or enum: return it from the
 * `default` branch. When a member is added and not handled, tsc fails here.
 * At runtime it returns `fallback`, so a value the API added after this build
 * renders the fallback instead of crashing the page.
 */
export function assertNever<T>(_value: never, fallback: T): T {
  return fallback
}
