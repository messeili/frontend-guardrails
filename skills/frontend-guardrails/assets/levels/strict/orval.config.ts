import { existsSync } from 'node:fs'
import { defineConfig } from 'orval'

// Runs in Node (pnpm generate:api), where import.meta.env does not exist:
// read the same .env Vite uses.
if (existsSync('.env')) {
  process.loadEnvFile('.env')
}
const API_BASE_URL = process.env.VITE_API_BASE_URL
if (API_BASE_URL === undefined) {
  throw new Error('Set VITE_API_BASE_URL to generate the API client.')
}
const input = { target: `${API_BASE_URL}/api-docs` }

export default defineConfig({
  // React Query hooks, types, and MSW handlers with realistic fake data.
  api: {
    input,
    output: {
      mode: 'tags-split',
      target: 'src/shared/api/generated',
      schemas: 'src/shared/api/generated/model',
      client: 'react-query',
      httpClient: 'axios',
      mock: true,
      override: {
        mutator: { path: 'src/shared/api/http-client.ts', name: 'httpClient' },
      },
    },
  },
  // Zod schemas for every operation: model/ mappers parse responses with them.
  zod: {
    input,
    output: {
      mode: 'tags-split',
      target: 'src/shared/api/generated/zod',
      client: 'zod',
    },
  },
})
