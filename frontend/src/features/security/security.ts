import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  api,
  type Action,
  type ActivityList,
  type Me,
  type SecurityRules,
  type Session,
} from '../../shared/api/client'
import { SESSION_KEY } from '../session/session'

const RULES_KEY = ['security']
const SESSIONS_KEY = ['sessions']
export const ACTIVITY_SIZE = 50

export function useRules() {
  return useQuery({
    queryKey: RULES_KEY,
    queryFn: () => api<SecurityRules>('GET', '/settings/security'),
    // El formulario parte de lo guardado; no se reemplaza mientras se escribe.
    refetchOnWindowFocus: false,
  })
}

export function useSaveRules(me: Me) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: SecurityRules) =>
      api<SecurityRules>('PUT', '/settings/security', { body, csrf: me.csrf_token }),
    onSuccess: (rules) => {
      client.setQueryData(RULES_KEY, rules)
      void client.invalidateQueries({ queryKey: SESSION_KEY })
      void client.invalidateQueries({ queryKey: SESSIONS_KEY })
    },
  })
}

/** Las propias se piden en `/auth/sessions`; las de todos, en `/sessions`. */
export type Scope = '/auth/sessions' | '/sessions'

export function useSessions(scope: Scope) {
  return useQuery({
    queryKey: [...SESSIONS_KEY, scope],
    queryFn: async () => (await api<{ items: Session[] }>('GET', scope)).items,
  })
}

export function useCloseSessions(me: Me, scope: Scope) {
  const client = useQueryClient()
  return useMutation({
    // Sin identificador se cierran todas las demás propias.
    mutationFn: (id?: string) =>
      api<void>('DELETE', id ? `${scope}/${id}` : scope, { csrf: me.csrf_token }),
    onSettled: () => client.invalidateQueries({ queryKey: SESSIONS_KEY }),
  })
}

export function useActivity(offset: number, text: string, action: Action | '') {
  const query = new URLSearchParams({ limit: String(ACTIVITY_SIZE), offset: String(offset) })
  if (text) query.set('q', text)
  if (action) query.set('action', action)
  return useQuery({
    queryKey: ['activity', String(query)],
    queryFn: () => api<ActivityList>('GET', `/activity?${query}`),
    placeholderData: keepPreviousData,
  })
}
