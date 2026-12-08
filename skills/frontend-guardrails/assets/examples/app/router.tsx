import { createBrowserRouter } from 'react-router'
import { RouteErrorBoundary } from '@/app/route-error-boundary'
import { TasksPage } from '@/pages/tasks-page'

/** The one route tree: routes point at pages; guards wrap them as layout routes. */
export const router = createBrowserRouter([
  {
    path: '/',
    errorElement: <RouteErrorBoundary />,
    children: [{ index: true, element: <TasksPage /> }],
  },
])
