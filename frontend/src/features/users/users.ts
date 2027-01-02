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

export type UserForm = {
  username: string
  full_name: string
  role: Role
  custom_role_id: string | null
}

export type UserStatus = 'active' | 'inactive' | 'locked'
/** `role` es uno del sistema o `custom:<id>` para uno propio. */
export type UserFilters = { text: string; role: string; status: string }

export const roleValue = (role: Role, id: string | null) => (id ? `custom:${id}` : role)

export function parseRole(value: string): { role: Role; custom_role_id: string | null } {
  const [role, id] = value.split(':')
  return { role: role as Role, custom_role_id: id ?? null }
}

export function useUsers(offset: number, { text, role, status }: UserFilters) {
  const query = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) })
  if (text) query.set('q', text)
  if (role) {
    const parsed = parseRole(role)
    if (parsed.custom_role_id) query.set('custom_role_id', parsed.custom_role_id)
    else query.set('role', parsed.role)
  }
  if (status) query.set('status', status)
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

export function useUnlockUser(me: Me, user: User) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api<User>('POST', `/users/${user.id}/unlock`, { csrf: me.csrf_token }),
    onSuccess: () => client.invalidateQueries({ queryKey: USERS_KEY }),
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
