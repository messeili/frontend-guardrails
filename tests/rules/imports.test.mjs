import { config, file, rule, ruleTester } from '../helpers.mjs'

const feature = file('src/features/tasks/components/task-row.tsx')

ruleTester.run('no-relative-imports', rule('no-relative-imports'), {
  valid: [
    { code: "import x from '@/utils/y'", filename: feature },
    { code: "import React from 'react'", filename: feature },
  ],
  invalid: [
    {
      code: "import { a } from './task-cell'",
      filename: feature,
      output: "import { a } from '@/features/tasks/components/task-cell'",
      errors: 1,
    },
    {
      code: "import { b } from '../model/task'",
      filename: feature,
      output: "import { b } from '@/features/tasks/model/task'",
      errors: 1,
    },
    {
      code: "export * from './task-cell'",
      filename: feature,
      output: "export * from '@/features/tasks/components/task-cell'",
      errors: 1,
    },
    {
      code: "const m = import('./lazy')",
      filename: feature,
      output: "const m = import('@/features/tasks/components/lazy')",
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
    { code: "import { Button } from '@/components/ui/button'", filename: feature },
  ],
  invalid: [
    { code: "import { x } from '@/features/projects/hooks/use-projects'", filename: feature, errors: 1 },
    { code: "export { x } from '@/features/projects/model/project'", filename: feature, errors: 1 },
    { code: "export * from '@/features/projects/model/project'", filename: feature, errors: 1 },
    { code: "const m = import('@/features/projects/components/card')", filename: feature, errors: 1 },
    {
      // Shared code reaching into a feature also goes through the index.
      code: "import { x } from '@/features/tasks/model/task'",
      filename: file('src/components/layout/header.tsx'),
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
    "import type { TaskDto } from '@/api/manual/tasks'",
    "import type { Task } from '@/api/generated/model/task'",
    "import { Task } from '@/api/generated/model/task'",
    "import { format } from 'date-fns'",
    "import { thing } from 'react-dropzone-helpers'",
  ],
  [
    "import { useState } from 'react'",
    "import { useQuery } from '@tanstack/react-query'",
    "import { useTranslation } from 'react-i18next'",
    "import i18n from '@/i18n'",
    "import { useAuthStore } from '@/stores/auth'",
    "import { parseAsInteger } from 'nuqs'",
    "import { useNavigate } from 'react-router'",
    "import { listTasks } from '@/api/manual/tasks'",
    "import { x } from '../../api/manual/tasks'",
  ]
)

restricted(
  'component-imports',
  config.COMPONENT_IMPORTS,
  [
    "import type { TaskDto } from '@/api/manual/tasks'",
    "import { useTaskList } from '@/features/tasks/hooks/use-task-list'",
    "import { Button } from '@/components/ui/button'",
  ],
  [
    "import { useCreateTask } from '@/api/manual/tasks'",
    "import { useQuery } from '@tanstack/react-query'",
    "import { useAuthStore } from '@/stores/auth'",
    "import { canEdit } from '@/constants/route-permissions'",
  ]
)

restricted(
  'http-client-imports',
  config.HTTP_CLIENT_IMPORTS,
  [
    "import type { AxiosError } from 'axios'",
    "import { listTasksQueryOptions } from '@/api/manual/tasks'",
  ],
  [
    "import axios from 'axios'",
    "import { httpClient } from '@/api/instances/http-client'",
  ]
)
