import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api, type Me } from '../../shared/api/client'

export const SESSION_KEY = ['session']

const RECOVERY_INTERVAL = 30_000

async function fetchMe(): Promise<Me | null> {
  try {
    return await api<Me>('GET', '/auth/me')
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

/** La sesión actual; null si no se ha ingresado. */
export function useSession() {
  return useQuery({
    queryKey: SESSION_KEY,
    queryFn: fetchMe,
    retry: false,
    // Un televisor encendido antes que el servidor se recupera solo.
    refetchInterval: ({ state }) => (state.status === 'error' ? RECOVERY_INTERVAL : false),
  })
}

export function useLogin() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { username: string; password: string }) =>
      api<Me>('POST', '/auth/login', { body }),
    onSuccess: (me) => client.setQueryData(SESSION_KEY, me),
  })
}

export function useLogout(csrf: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api<void>('POST', '/auth/logout', { csrf }),
    onSuccess: () => {
      client.setQueryData(SESSION_KEY, null)
      // Ningún dato de la persona anterior queda en memoria.
      client.removeQueries({ predicate: (query) => query.queryKey[0] !== SESSION_KEY[0] })
    },
  })
}

export function useChangePassword(csrf: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { current_password: string; new_password: string }) =>
      api<void>('POST', '/auth/password', { body, csrf }),
    onSuccess: () => client.invalidateQueries({ queryKey: SESSION_KEY }),
  })
}
