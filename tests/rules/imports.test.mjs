import { config, file, makeRuleTester, rule, TEMPLATES } from '../helpers.mjs'

// layer-boundaries reads paths relative to ESLint's cwd, the repo root.
process.chdir(TEMPLATES)
const ruleTester = makeRuleTester()

const feature = file('src/features/tasks/ui/task-row.tsx')

ruleTester.run('no-relative-imports', rule('no-relative-imports'), {
  valid: [
    { code: "import x from '@/utils/y'", filename: feature },
    { code: "import React from 'react'", filename: feature },
  ],
  invalid: [
    {
      code: "import { a } from './task-cell'",
      filename: feature,
      output: "import { a } from '@/features/tasks/ui/task-cell'",
      errors: 1,
    },
    {
      code: "import { b } from '../domain/task'",
      filename: feature,
      output: "import { b } from '@/features/tasks/domain/task'",
      errors: 1,
    },
    {
      code: "export * from './task-cell'",
      filename: feature,
      output: "export * from '@/features/tasks/ui/task-cell'",
      errors: 1,
    },
    {
      code: "const m = import('./lazy')",
      filename: feature,
      output: "const m = import('@/features/tasks/ui/lazy')",
      errors: 1,
    },
    {
      // Outside src/: reported, never rewritten.
      code: "import cfg from '../vite.config'",
      filename: file('src/main.tsx'),
      output: null,
      errors: 1,
    },
  ],
})

ruleTester.run('feature-public-api', rule('feature-public-api'), {
  valid: [
    { code: "import { x } from '@/features/projects'", filename: feature },
    { code: "import { y } from '@/features/tasks/hooks/use-task-list'", filename: feature },
    { code: "import { Button } from '@/shared/ui/primitives/button'", filename: feature },
  ],
  invalid: [
    { code: "import { x } from '@/features/projects/hooks/use-projects'", filename: feature, errors: 1 },
    { code: "export { x } from '@/features/projects/model/project'", filename: feature, errors: 1 },
    { code: "export * from '@/features/projects/model/project'", filename: feature, errors: 1 },
    { code: "const m = import('@/features/projects/components/card')", filename: feature, errors: 1 },
    {
      // Shared code reaching into a feature also goes through the index.
      code: "import { x } from '@/features/tasks/domain/task'",
      filename: file('src/pages/home-page.tsx'),
      errors: 1,
    },
  ],
})

const restricted = (id, options, valid, invalid) =>
  ruleTester.run(id, rule(id), {
    valid: valid.map((code) => ({ code, options: [options] })),
    invalid: invalid.map((code) => ({ code, options: [options], errors: 1 })),
  })

restricted(
  'pure-module-imports',
  config.PURE_MODULE_IMPORTS,
  [
    "import type { TaskDto } from '@/features/tasks/api/tasks'",
    "import type { Task } from '@/shared/api/generated/model/task'",
    "import { Task } from '@/shared/api/generated/model/task'",
    "import type { TranslationKey } from '@/shared/types/i18n'",
    "import type { ParseKeys } from 'i18next'",
    "import { assertNever } from '@/shared/lib/assert-never'",
    "import { taskRules } from '@/domain/task'",
    "import { z } from 'zod'",
    "import { format } from 'date-fns'",
    "import { thing } from 'react-dropzone-helpers'",
  ],
  [
    "import { useState } from 'react'",
    "import { useQuery } from '@tanstack/react-query'",
    "import { useTranslation } from 'react-i18next'",
    "import i18n from '@/shared/i18n'",
    "import i18next from 'i18next'",
    "import { parseAsInteger } from 'nuqs'",
    "import { useNavigate } from 'react-router'",
    "import { create } from 'zustand'",
    "import { useForm } from 'react-hook-form'",
    "import { Check } from 'lucide-react'",
    "import { cva } from 'class-variance-authority'",
    "import { cn } from 'cn'",
    "import { Button } from '@/shared/ui/primitives/button'",
    "import { Dialog } from '@base-ui/react/dialog'",
    "import { useTaskList } from '@/features/tasks/hooks/use-task-list'",
    "import { TaskRow } from '../ui/task-row'",
    "import { listTasks } from '@/features/tasks/api/tasks'",
    "import { httpClient } from '@/shared/api/http-client'",
    "import { env } from '@/shared/config/env'",
  ]
)

restricted(
  'ui-agnostic-imports',
  config.SHARED_UI_IMPORTS,
  [
    "import { Button } from '@/shared/ui/primitives/button'",
    "import { formatDate } from '@/shared/lib/dates'",
    "import { cn } from 'cn'",
    "import { cva } from 'class-variance-authority'",
    "import { AlertCircle } from 'lucide-react'",
    "import { useState } from 'react'",
  ],
  [
    "import type { Task } from '@/features/tasks/domain/task'",
    "import { TaskList } from '@/features/tasks'",
    "import type { TaskDto } from '@/shared/api/generated/model/task'",
    "import { useTranslation } from 'react-i18next'",
    "import { FormError } from '@/shared/i18n/form-error'",
    "import { env } from '@/shared/config/env'",
    "import { useNavigate } from 'react-router'",
    "import { useQuery } from '@tanstack/react-query'",
    "import { taskRules } from '@/domain/task'",
    "import type { TranslationKey } from '@/shared/types/i18n'",
  ]
)

restricted(
  'component-imports',
  config.COMPONENT_IMPORTS,
  [
    "import type { TaskDto } from '@/features/tasks/api/tasks'",
    "import { useTaskList } from '@/features/tasks/hooks/use-task-list'",
    "import { Button } from '@/shared/ui/primitives/button'",
    "import { FormError } from '@/shared/i18n/form-error'",
  ],
  [
    "import { useCreateTask } from '@/features/tasks/api/tasks'",
    "import { useCreateTask } from '../api/tasks'",
    "import { httpClient } from '@/shared/api/http-client'",
    "import { useQuery } from '@tanstack/react-query'",
    "import { create } from 'zustand'",
    "import { useTaskStore } from '@/features/tasks/store'",
    "import { canEdit } from '@/shared/lib/permissions'",
  ]
)

restricted(
  'hook-imports',
  config.HOOK_IMPORTS,
  [
    "import { toTasks } from '@/features/tasks/domain/task'",
    "import { useListTasks } from '@/features/tasks/api/tasks'",
  ],
  [
    "import { TaskRow } from '@/features/tasks/ui/task-row'",
    "import { TaskRow } from '../ui/task-row'",
    "import { TasksPage } from '@/pages/tasks-page'",
  ]
)

restricted(
  'http-client-imports',
  config.HTTP_CLIENT_IMPORTS,
  [
    "import type { AxiosError } from 'axios'",
    "import { listTasksQueryOptions } from '@/features/tasks/api/tasks'",
  ],
  [
    "import axios from 'axios'",
    "import { httpClient } from '@/shared/api/http-client'",
    "import { queryClient } from '@/shared/api/query-client'",
  ]
)

const layers = [config.LAYERS]
const at = (rel) => file(rel)

ruleTester.run('layer-boundaries', rule('layer-boundaries'), {
  valid: [
    { code: "import { TasksPage } from '@/pages/tasks-page'", filename: at('src/app/router.tsx'), options: layers },
    { code: "import { TaskList } from '@/features/tasks'", filename: at('src/pages/tasks-page.tsx'), options: layers },
    { code: "import { rules } from '@/domain/task'", filename: at('src/features/tasks/domain/task.ts'), options: layers },
    { code: "import { cn } from '@/shared/lib/cn'", filename: at('src/domain/task/rules.ts'), options: layers },
    { code: "import { Button } from '@/shared/ui/primitives/button'", filename: at('src/shared/ui/page-states/x.tsx'), options: layers },
    { code: "import { router } from '@/app/router'", filename: at('src/main.tsx'), options: layers },
    { code: "import x from '@/app/x'", filename: at('src/test/render.tsx'), options: layers },
    { code: "import x from 'react'", filename: at('src/shared/ui/button.tsx'), options: layers },
  ],
  invalid: [
    { code: "import { TaskList } from '@/features/tasks'", filename: at('src/shared/ui/list.tsx'), options: layers, errors: [{ message: /"shared" cannot import from "features"/ }] },
    { code: "import { TasksPage } from '@/pages/tasks-page'", filename: at('src/features/tasks/ui/x.tsx'), options: layers, errors: 1 },
    { code: "import { router } from '@/app/router'", filename: at('src/pages/x.tsx'), options: layers, errors: 1 },
    { code: "import { TaskList } from '@/features/tasks'", filename: at('src/domain/task/rules.ts'), options: layers, errors: 1 },
    { code: "import { rules } from '@/domain/task'", filename: at('src/shared/lib/x.ts'), options: layers, errors: 1 },
    { code: "import { x } from '../../features/tasks'", filename: at('src/shared/ui/list.tsx'), options: layers, errors: 1 },
    { code: "export { x } from '@/pages/home'", filename: at('src/features/a/index.ts'), options: layers, errors: 1 },
    { code: "const m = import('@/app/router')", filename: at('src/pages/x.tsx'), options: layers, errors: 1 },
    { code: "import type { Task } from '@/features/tasks'", filename: at('src/shared/types/x.ts'), options: layers, errors: 1 },
  ],
})
