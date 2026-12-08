import { rule, ruleTester } from '../helpers.mjs'

const zod = "import { z } from 'zod'\n"

ruleTester.run('static-zod-schema', rule('static-zod-schema'), {
  valid: [
    `${zod}const schema = z.object({ title: z.string().min(1, 'tasks.form.titleRequired') })`,
    `${zod}function buildSchema() { return z.string() }`,
    'function TaskForm() { const x = other.object({}) }',
  ],
  invalid: [
    { code: `${zod}function TaskForm() { const s = z.object({ a: z.string() }) }`, errors: 1 },
    { code: `${zod}function useTaskForm() { const s = z.string().min(1) }`, errors: 1 },
    { code: `${zod}const TaskForm = memo(() => { const s = z.string() })`, errors: 1 },
    { code: 'function useTaskForm() { const s = getTaskSchema(mode) }', errors: 1 },
  ],
})

ruleTester.run('no-t-in-schema', rule('no-t-in-schema'), {
  valid: [
    `${zod}const s = z.string().min(1, 'tasks.form.titleRequired')`,
    "const label = t('tasks.form.title')",
  ],
  invalid: [
    { code: `${zod}const s = z.string().min(1, t('tasks.form.titleRequired'))`, errors: 1 },
    { code: `${zod}const s = z.string().min(1, { message: i18n.t('tasks.form.x') })`, errors: 1 },
  ],
})

ruleTester.run('use-form-resolver', rule('use-form-resolver'), {
  valid: [
    'useForm({ resolver: zodResolver(schema), defaultValues })',
    'useForm(options)',
    'useForm({ ...base })',
  ],
  invalid: [
    { code: 'useForm({ defaultValues: {} })', errors: 1 },
    { code: 'useForm()', errors: 1 },
  ],
})

ruleTester.run('use-form-default-values', rule('use-form-default-values'), {
  valid: [
    'useForm({ resolver, defaultValues: { title: "" } })',
    'useForm({ resolver, values: data })',
  ],
  invalid: [{ code: 'useForm({ resolver })', errors: 1 }],
})

ruleTester.run('no-form-sync-effect', rule('no-form-sync-effect'), {
  valid: [
    'const form = useForm(o)\nconst onClick = () => form.reset()',
    'const other = make()\nuseEffect(() => { other.reset() }, [])',
    'const form = useForm(o)\nuseEffect(() => form.subscribe({ callback }), [form])',
  ],
  invalid: [
    { code: 'const form = useForm(o)\nuseEffect(() => { form.reset(data) }, [data])', errors: 1 },
    { code: 'const f = useFormContext()\nuseLayoutEffect(() => { f.setValue("title", x) })', errors: 1 },
    { code: 'function C({ form }: { form: UseFormReturn }) { useEffect(() => { form.setValue("a", 1) }) }', errors: 1 },
  ],
})
