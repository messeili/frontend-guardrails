import { createBrowserRouter } from 'react-router'
import { RouteErrorBoundary } from '@/components/route-error-boundary'

// One route tree. ADAPT: pages, layouts and guard routes (ProtectedRoute,
// RoleRoute). The root route always has the error boundary.
export const router = createBrowserRouter([
  {
    path: '/',
    errorElement: <RouteErrorBoundary />,
    children: [],
  },
])
