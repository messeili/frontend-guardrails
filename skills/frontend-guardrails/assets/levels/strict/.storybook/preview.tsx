import { withThemeByClassName } from '@storybook/addon-themes'
import type { Preview } from '@storybook/react-vite'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { mswLoader } from 'msw-storybook-addon/csf3'
import { NuqsTestingAdapter } from 'nuqs/adapters/testing'
import { handlers } from '@/test/msw/handlers'
import '@/shared/i18n'
import '@/index.css'

const preview: Preview = {
  parameters: {
    // Accessibility violations fail the story test (Storybook UI, CLI and CI).
    a11y: { test: 'error' },
    // Shared Orval-generated handlers; a story overrides with its own list.
    msw: [...handlers],
    layout: 'padded',
  },
  loaders: [mswLoader()],
  decorators: [
    // Every story renders in light and dark; review both.
    withThemeByClassName({
      themes: { light: '', dark: 'dark' },
      defaultTheme: 'light',
    }),
    (Story) => (
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <NuqsTestingAdapter>
          <Story />
        </NuqsTestingAdapter>
      </QueryClientProvider>
    ),
  ],
}

export default preview
