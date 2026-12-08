import { file, rule, ruleTester } from '../helpers.mjs'

ruleTester.run('query-key-helpers', rule('query-key-helpers'), {
  valid: [
    'useQuery({ queryKey: getListTasksQueryKey(params), queryFn })',
    'queryClient.invalidateQueries({ queryKey: getListTasksQueryKey() })',
    'useQuery({ queryKey: [...base, id], queryFn })',
  ],
  invalid: [
    { code: "useQuery({ queryKey: ['/api/tasks'], queryFn })", errors: 1 },
    { code: 'useQuery({ queryKey: [`/api/tasks/${id}`], queryFn })', errors: 1 },
    { code: "queryClient.invalidateQueries(['tasks'])", errors: 1 },
    { code: "queryClient.setQueryData(['tasks', id], data)", errors: 1 },
    { code: "queryClient.invalidateQueries({ queryKey: ['tasks'] })", errors: 1 },
  ],
})

ruleTester.run('no-fetch', rule('no-fetch'), {
  valid: ['api.fetch()', 'refetch()', 'query.refetch()'],
  invalid: [
    { code: "fetch('/api/tasks')", errors: 1 },
    { code: "window.fetch('/api/tasks')", errors: 1 },
    { code: "globalThis.fetch('/api/tasks')", errors: 1 },
  ],
})

ruleTester.run('no-import-meta-env', rule('no-import-meta-env'), {
  valid: ['const u = import.meta.url', 'const e = env.API_BASE_URL'],
  invalid: [{ code: 'const u = import.meta.env.VITE_API_BASE_URL', errors: 1 }],
})

ruleTester.run('no-raw-role-strings', rule('no-raw-role-strings'), {
  valid: ['const a = role === Role.ADMIN', "const b = status === 'OTHER'"],
  invalid: [
    { code: "const a = role === 'ADMIN'", errors: 1 },
    { code: "const b = 'EDITOR' !== user.role", errors: 1 },
  ],
})

ruleTester.run('no-direct-web-storage', rule('no-direct-web-storage'), {
  valid: ['session.getAccessToken()', 'const s = storage.localStorage'],
  invalid: [
    { code: "localStorage.getItem('a')", errors: 1 },
    { code: "sessionStorage.setItem('a', 'b')", errors: 1 },
    { code: "window.localStorage.getItem('a')", errors: 1 },
  ],
})

ruleTester.run('zustand-selector-required', rule('zustand-selector-required'), {
  valid: ['const user = useAuthStore((s) => s.user)', 'const x = useMemo(fn, [])'],
  invalid: [{ code: 'const store = useAuthStore()', errors: 1 }],
})

const component = file('src/features/tasks/components/task-card.tsx')

ruleTester.run('one-component-per-file', rule('one-component-per-file'), {
  valid: [
    { code: 'export function TaskCard() { return <div /> }', filename: component },
    {
      code: 'const renderCell = () => <span />\nexport function TaskCard() { return <div>{renderCell()}</div> }',
      filename: component,
    },
    {
      code: 'export function useRows() { return <div /> }\nexport function TaskCard() { return <div /> }',
      filename: component,
    },
  ],
  invalid: [
    {
      code: 'function Badge() { return <span /> }\nexport function TaskCard() { return <div><Badge /></div> }',
      filename: component,
      errors: [{ message: /`Badge` is a second component/ }],
    },
  ],
})

const states = (n) => `function TaskForm() {\n${Array.from({ length: n }, (_, i) => `  const [s${i}, set${i}] = useState(0)`).join('\n')}\n}`

ruleTester.run('max-use-state', rule('max-use-state'), {
  valid: [states(4), `function A() { ${'useState(0);'.repeat(3)} }\nfunction B() { ${'useState(0);'.repeat(3)} }`],
  invalid: [{ code: states(5), errors: 1 }],
})

const props = (n) => Array.from({ length: n }, (_, i) => `p${i}`).join(', ')

ruleTester.run('max-component-props', rule('max-component-props'), {
  valid: [
    `function TaskCard({ ${props(8)} }) { return null }`,
    `function helper({ ${props(12)} }) { return null }`,
    `import type { BigProps } from './types'\nfunction TaskCard(p: BigProps) { return null }`,
  ],
  invalid: [
    { code: `function TaskCard({ ${props(9)} }) { return null }`, errors: 1 },
    {
      code: `interface Props { ${Array.from({ length: 9 }, (_, i) => `p${i}: string`).join('; ')} }\nfunction TaskCard(p: Props) { return null }`,
      errors: 1,
    },
    {
      code: `type Props = { ${Array.from({ length: 9 }, (_, i) => `p${i}: string`).join('; ')} }\nconst TaskCard: React.FC<Props> = (p) => null`,
      errors: 1,
    },
  ],
})
