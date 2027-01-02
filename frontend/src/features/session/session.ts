import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api, type Me } from '../../shared/api/client'

const SESSION_KEY = ['session']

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
  return useQuery({ queryKey: SESSION_KEY, queryFn: fetchMe, retry: false })
}

export function useLogin() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { email: string; password: string }) =>
      api<Me>('POST', '/auth/login', { body }),
    onSuccess: (me) => client.setQueryData(SESSION_KEY, me),
  })
}

/** Una sesión vencida durante una acción devuelve a la pantalla de ingreso. */
function useSessionMutation<T>(run: (body: T) => Promise<void>, onSuccess: () => unknown) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: run,
    onSuccess,
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) {
        client.setQueryData(SESSION_KEY, null)
      }
    },
  })
}

export function useLogout(csrf: string) {
  const client = useQueryClient()
  return useSessionMutation<void>(
    () => api('POST', '/auth/logout', { csrf }),
    () => {
      client.setQueryData(SESSION_KEY, null)
      // Ningún dato de la persona anterior queda en memoria.
      client.removeQueries({ predicate: (query) => query.queryKey[0] !== SESSION_KEY[0] })
    },
  )
}

export function useChangePassword(csrf: string) {
  const client = useQueryClient()
  return useSessionMutation<{ current_password: string; new_password: string }>(
    (body) => api('POST', '/auth/password', { body, csrf }),
    () => client.invalidateQueries({ queryKey: SESSION_KEY }),
  )
}
