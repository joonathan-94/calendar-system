import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'

import { SESSION_KEY } from '../features/session/session'
import { ApiError } from '../shared/api/client'

/** Si la sesión venció durante cualquier petición, se vuelve a la pantalla de ingreso. */
export function createQueryClient(): QueryClient {
  const onError = (error: Error) => {
    if (error instanceof ApiError && error.code === 'UNAUTHENTICATED') {
      client.setQueryData(SESSION_KEY, null)
    }
  }
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: { queries: { retry: false } },
  })
  return client
}
