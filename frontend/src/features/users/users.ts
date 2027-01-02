import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  api,
  type Me,
  type Role,
  type TemporaryPassword,
  type User,
  type UserCreated,
  type UserList,
} from '../../shared/api/client'
import { SESSION_KEY } from '../session/session'

const USERS_KEY = ['users']
export const PAGE_SIZE = 50

export type UserForm = { username: string; full_name: string; role: Role }

export function useUsers(offset: number, text: string) {
  const query = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) })
  if (text) query.set('q', text)
  return useQuery({
    queryKey: [...USERS_KEY, String(query)],
    queryFn: () => api<UserList>('GET', `/users?${query}`),
    placeholderData: keepPreviousData,
  })
}

export function useCreateUser(me: Me) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: UserForm) =>
      api<UserCreated>('POST', '/users', { body, csrf: me.csrf_token }),
    onSuccess: () => client.invalidateQueries({ queryKey: USERS_KEY }),
  })
}

export function useUpdateUser(me: Me, user: User) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: UserForm & { is_active: boolean }) =>
      api<User>('PATCH', `/users/${user.id}`, { body, csrf: me.csrf_token }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: USERS_KEY })
      if (user.id === me.user.id) await client.invalidateQueries({ queryKey: SESSION_KEY })
    },
  })
}

export function useResetPassword(me: Me, user: User) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () =>
      api<TemporaryPassword>('POST', `/users/${user.id}/reset-password`, { csrf: me.csrf_token }),
    onSuccess: () => client.invalidateQueries({ queryKey: USERS_KEY }),
  })
}
