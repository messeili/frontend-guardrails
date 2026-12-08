import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { TaskList } from '@/features/tasks/components/task-list'

describe('TaskList', () => {
  it('shows the rows the API returns', async () => {
    server.use(
      http.get('*/api/tasks', () =>
        HttpResponse.json({ content: [{ id: 1, title: 'Write docs' }] })
      )
    )
    renderWithProviders(<TaskList />)
    expect(await screen.findByText('Write docs')).toBeInTheDocument()
  })

  it('shows the empty state', async () => {
    server.use(http.get('*/api/tasks', () => HttpResponse.json({ content: [] })))
    renderWithProviders(<TaskList />)
    expect(await screen.findByText('No tasks yet.')).toBeInTheDocument()
  })

  it('shows the error state with retry', async () => {
    server.use(
      http.get('*/api/tasks', () => new HttpResponse(null, { status: 500 }))
    )
    renderWithProviders(<TaskList />)
    expect(
      await screen.findByRole('button', { name: 'Try again' })
    ).toBeInTheDocument()
  })
})
