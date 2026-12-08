import { rule, ruleTester } from '../helpers.mjs'

ruleTester.run('no-literal-fallback', rule('no-literal-fallback'), {
  valid: ['const a = x ?? y', 'const b = x ?? null', 'const c = x || undefined'],
  invalid: [
    { code: 'const a = x ?? 0', errors: 1 },
    { code: "const b = x || ''", errors: 1 },
    { code: "const c = x ?? '-'", errors: 1 },
    { code: 'const d = x ?? -1', errors: 1 },
    { code: 'const e = x ?? ``', errors: 1 },
  ],
})

ruleTester.run('no-null-checks-in-components', rule('no-null-checks-in-components'), {
  valid: ['const a = count === 0', 'const b = x || y', "const c = kind === 'ready'"],
  invalid: [
    { code: 'const a = x == null', errors: 1 },
    { code: 'const b = x !== undefined', errors: 1 },
    { code: 'const c = null === x', errors: 1 },
    { code: 'const d = a ?? b', errors: 1 },
  ],
})

ruleTester.run('no-nullish-conversion', rule('no-nullish-conversion'), {
  valid: ['const a = s || undefined', 'const b = x ?? 0', 'const c = x ?? y'],
  invalid: [
    { code: 'const a = x ?? undefined', errors: 1 },
    { code: 'const b = x ?? null', errors: 1 },
    { code: 'const c = x || null', errors: 1 },
  ],
})

ruleTester.run('no-in-narrowing', rule('no-in-narrowing'), {
  valid: [
    "function isTask(v: unknown): v is Task { return typeof v === 'object' && v !== null && 'id' in v }",
    "const isA = (v: X): v is A => 'a' in v",
    'const has = key in obj',
  ],
  invalid: [{ code: "if ('text' in label) { use(label.text) }", errors: 1 }],
})

ruleTester.run('union-requires-discriminant', rule('union-requires-discriminant'), {
  valid: [
    "type T = { kind: 'a'; a: string } | { kind: 'b'; b: number }",
    "type T = { status: 'open' | 'draft'; x: 1 } | { status: 'done' }",
    'type T = string | number',
    "type T = { kind: 'a' } | Other",
    'type T = { a: string }',
  ],
  invalid: [
    { code: 'type T = { a: string } | { b: number }', errors: 1 },
    { code: "type T = { kind?: 'a' } | { kind: 'b' }", errors: 1 },
    { code: "type T = { kind: 'a' } | { type: 'b' }", errors: 1 },
  ],
})

ruleTester.run('record-key-must-be-union', rule('record-key-must-be-union'), {
  valid: [
    "const m: Record<Status, string> = { open: 'a', done: 'b' }",
    'const byId: Record<string, Item> = {}',
    'function f(x: Record<string, number>) { return x }',
  ],
  invalid: [
    { code: "const m: Record<string, string> = { open: 'a' }", errors: 1 },
    { code: 'const m = { open: 1 } satisfies Record<string, number>', errors: 1 },
  ],
})

ruleTester.run('prefer-switch-or-map', rule('prefer-switch-or-map'), {
  valid: [
    "if (s === 'a') { a() } else if (s === 'b') { b() } else { c() }",
    "if (s === 'a') { a() } else if (t === 'b') { b() } else if (s === 'c') { c() }",
    "if (typeof v === 'string') { a() } else if (typeof v === 'number') { b() } else if (typeof v === 'boolean') { c() }",
    "const x = s === 'a' ? 1 : 2",
  ],
  invalid: [
    {
      code: "if (s === 'a') { a() } else if (s === 'b') { b() } else if (s === 'c') { c() }",
      errors: 1,
    },
    { code: "const x = s === 'a' ? 1 : s === 'b' ? 2 : s === 'c' ? 3 : 4", errors: 1 },
    { code: 'if (n === 1) { a() } else if (2 === n) { b() } else if (n === 3) { c() }', errors: 1 },
  ],
})
