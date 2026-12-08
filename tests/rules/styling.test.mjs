import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { config, rule, ruleTester } from '../helpers.mjs'

ruleTester.run('no-hardcoded-colors', rule('no-hardcoded-colors'), {
  valid: [
    "const a = <div className='bg-primary text-muted-foreground' />",
    "const b = 'oklch(from var(--chart-1) l c h / 0.1)'",
    "const c = <a href='#section'>x</a>",
    "const d = '#add'",
    // Arbitrary [..] values in classes are better-tailwindcss' job.
    "const e = <div className='bg-[#fff]' />",
  ],
  invalid: [
    { code: "const a = '#ff0000'", errors: 1 },
    { code: "const b = 'rgb(0, 0, 0)'", errors: 1 },
    { code: "const c = <div style={{ color: '#fff' }} />", errors: 1 },
    { code: "const d = cn('ring', '#abc')", errors: 1 },
    { code: 'const e = `hsl(${h} 50% 50%)`', errors: 1 },
  ],
})

ruleTester.run('no-inline-styles', rule('no-inline-styles'), {
  valid: [
    "const a = <div style={{ '--w': `${pct}%` }} className='w-(--w)' />",
    "const b = <div style={{ ['--w']: x } as CSSProperties} />",
    'const c = <div className="flex" />',
  ],
  invalid: [
    { code: "const a = <div style={{ color: 'red' }} />", errors: 1 },
    { code: 'const b = <div style={styles} />', errors: 1 },
    { code: "const c = <div style={{ '--w': x, width: x }} />", errors: 1 },
  ],
})

ruleTester.run('no-css-file-imports', rule('no-css-file-imports'), {
  valid: ["import { cn } from 'cn'", "import data from './x.json'"],
  invalid: [
    { code: "import './card.css'", errors: 1 },
    { code: "import styles from './card.module.css'", errors: 1 },
    { code: "import './card.scss'", errors: 1 },
    { code: "import './card.less'", errors: 1 },
  ],
})

ruleTester.run('no-physical-direction-classes', rule('no-physical-direction-classes'), {
  valid: [
    "const a = <div className='ms-2 pe-4 start-0 text-start border-s rounded-e-md' />",
    "const b = <div className='html-content prose rounded-lg border-lime-500 flex' />",
    "const c = cn('me-2', isOpen && 'ps-4')",
    // Not a class context.
    "const d = 'ml-2'",
  ],
  invalid: [
    { code: "const a = <div className='ml-2' />", errors: 1 },
    { code: "const b = <div className='flex md:ml-2' />", errors: 1 },
    { code: "const c = <div className='-mr-1' />", errors: 1 },
    { code: "const d = <div className='text-left' />", errors: 1 },
    { code: "const e = <div className='border-l rounded-r-md' />", errors: 1 },
    { code: "const f = cn('pl-4', x)", errors: 1 },
    { code: "const g = cva('base', { variants: { side: { left: 'left-0' } } })", errors: 1 },
    { code: 'const h = <div className={`${x} pr-2`} />', errors: 1 },
  ],
})

describe('better-tailwindcss restricted class patterns', () => {
  const restricted = (cls) =>
    config.TAILWIND_RESTRICTED.some((r) => new RegExp(r.pattern).test(cls))
  it('blocks palette colors, arbitrary colors and sizes, and !important', () => {
    for (const cls of [
      'text-red-600',
      'dark:bg-gray-800/50',
      'hover:border-blue-50',
      'bg-[#fff]',
      'text-[13px]',
      'font-[790]',
      '!mt-2',
      'mt-2!',
    ]) {
      assert.equal(restricted(cls), true, cls)
    }
  })
  it('allows theme tokens and the type scale', () => {
    for (const cls of ['bg-primary', 'text-muted-foreground', 'text-sm', 'font-semibold', 'border-border', 'w-[60vh]']) {
      assert.equal(restricted(cls), false, cls)
    }
  })
})
