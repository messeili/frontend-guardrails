import { describe, expect, it } from 'vitest'
import { toTaskListView, toTasks } from '@/features/tasks/domain/task'

describe('toTasks', () => {
  it('maps API rows and decides every empty value', () => {
    const tasks = toTasks({
      content: [{ id: 1, title: null, dueDate: null }],
    })
    expect(tasks).toEqual([
      { id: 1, title: '', status: 'TODO', due: { kind: 'none' } },
    ])
  })

  it('drops rows without an id', () => {
    expect(toTasks({ content: [{ title: 'x' }] })).toEqual([])
  })
})

describe('toTaskListView', () => {
  it('keeps showing data when a refetch fails', () => {
    expect(toTaskListView([], true)).toEqual({ kind: 'ready', tasks: [] })
  })

  it('shows the error only without data', () => {
    expect(toTaskListView(undefined, true)).toEqual({ kind: 'failed' })
    expect(toTaskListView(undefined, false)).toEqual({ kind: 'loading' })
  })
})
