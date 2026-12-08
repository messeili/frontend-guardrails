import type { Meta, StoryObj } from '@storybook/react-vite'
import { EmptyState } from '@/components/page-states/empty-state'

const meta = {
  component: EmptyState,
  args: { message: 'No tasks yet.' },
} satisfies Meta<typeof EmptyState>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const LongMessage: Story = {
  args: {
    message:
      'Nothing matches these filters. Clear a filter or widen the date range to see more results.',
  },
}

export const RightToLeft: Story = {
  args: { message: 'لا توجد مهام بعد.' },
  decorators: [
    (Story) => (
      <div dir='rtl'>
        <Story />
      </div>
    ),
  ],
}
