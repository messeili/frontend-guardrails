import { rule, ruleTester } from '../helpers.mjs'

const withT = "import { useTranslation } from 'react-i18next'\nconst { t } = useTranslation()\n"

ruleTester.run('no-t-argument', rule('no-t-argument'), {
  valid: [
    `${withT}t('common.actions.save')`,
    `${withT}const label = t('tasks.list.empty')\nshow(label)`,
    'function f(t: number) { g(t) }',
    'const t = 1\ng(t)',
  ],
  invalid: [
    { code: `${withT}formatLabel(t)`, errors: 1 },
    { code: `${withT}build({ t, count })`, errors: 1 },
    { code: `${withT}const el = <Row t={t} />`, errors: 1 },
    { code: "import i18n from 'i18next'\nhelper(i18n.t)", errors: 1 },
    { code: "import type { TFunction } from 'i18next'\nfunction label(t: TFunction) { return t }", errors: 1 },
  ],
})

ruleTester.run('semantic-i18n-key', rule('semantic-i18n-key'), {
  valid: [
    `${withT}t('common.actions.save')`,
    `${withT}t('tasks.list.count', { count })`,
    `${withT}t(key)`,
    `${withT}t(\`tasks.list.empty\`)`,
    "const el = <Trans i18nKey='tasks.list.empty' />",
  ],
  invalid: [
    { code: `${withT}t('Save')`, errors: 1 },
    { code: `${withT}t('Notes:')`, errors: 1 },
    { code: `${withT}t('tasks')`, errors: 1 },
    { code: `${withT}t('a.b.c.d.e')`, errors: 1 },
    { code: `${withT}t('Tasks.List.Empty')`, errors: 1 },
    { code: "import i18n from '@/i18n'\ni18n.t('Something went wrong')", errors: 1 },
    { code: "const el = <Trans i18nKey='Hello world' />", errors: 1 },
  ],
})
