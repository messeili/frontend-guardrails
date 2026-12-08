import { describe, expect, it } from 'vitest'
import { assertNever } from '@/shared/lib/assert-never'

describe('assertNever', () => {
  it('returns the fallback for a value the build did not know about', () => {
    expect(assertNever('NEW' as never, 'unknown')).toBe('unknown')
  })
})
