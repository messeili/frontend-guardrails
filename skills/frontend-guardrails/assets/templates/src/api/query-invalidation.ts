import type { QueryClient } from '@tanstack/react-query'

/**
 * Invalidates all queries that match a specific API endpoint pattern
 * @param queryClient - The React Query client instance
 * @param apiEndpoint - The API endpoint to match (e.g., '/api/tasks')
 * @returns Promise that resolves when invalidation is complete
 */
export const invalidateQueriesByEndpoint = async (
  queryClient: QueryClient,
  apiEndpoint: string
): Promise<void> => {
  await queryClient.invalidateQueries({
    predicate: (query) => {
      const queryKey = query.queryKey
      if (Array.isArray(queryKey) && queryKey.length > 0) {
        const key = queryKey[0]
        return typeof key === 'string' && key.includes(apiEndpoint)
      }
      return false
    },
  })
}
