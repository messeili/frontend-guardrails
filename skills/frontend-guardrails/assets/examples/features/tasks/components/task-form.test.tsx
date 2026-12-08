import { HttpResponse, http } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/render'
import { TaskForm } from '@/features/tasks/components/task-form'

describe('TaskForm', () => {
  it('shows the translated schema message and sends nothing when invalid', async () => {
    const onCreated = vi.fn()
    renderWithProviders(<TaskForm onCreated={onCreated} />)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Enter a title.')).toBeInTheDocument()
    expect(onCreated).not.toHaveBeenCalled()
  })

  it('posts the mapped request and reports success', async () => {
    const onCreated = vi.fn()
    const posted = vi.fn()
    server.use(
      http.post('*/api/tasks', async ({ request }) => {
        posted(await request.json())
        return HttpResponse.json({ id: 1, title: 'Write docs' }, { status: 201 })
      })
    )
    renderWithProviders(<TaskForm onCreated={onCreated} />)
    await userEvent.type(screen.getByLabelText('Title'), 'Write docs')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await vi.waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
    expect(posted).toHaveBeenCalledWith({ title: 'Write docs' })
  })
})
