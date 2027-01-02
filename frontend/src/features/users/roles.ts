import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  api,
  type CustomRole,
  type Me,
  type Permission,
  type RoleList,
} from '../../shared/api/client'

const ROLES_KEY = ['roles']

export type RoleForm = { name: string; description: string | null; permissions: Permission[] }

export function useRoles() {
  return useQuery({ queryKey: ROLES_KEY, queryFn: () => api<RoleList>('GET', '/roles') })
}

function useRoleChange<Input, Output>(send: (input: Input) => Promise<Output>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: send,
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ROLES_KEY }),
        client.invalidateQueries({ queryKey: ['users'] }),
      ]),
  })
}

export function useSaveRole(me: Me, role?: CustomRole) {
  return useRoleChange((body: RoleForm) =>
    api<CustomRole>(role ? 'PUT' : 'POST', role ? `/roles/${role.id}` : '/roles', {
      body,
      csrf: me.csrf_token,
    }),
  )
}

export function useDeleteRole(me: Me, role: CustomRole) {
  return useRoleChange(() => api<void>('DELETE', `/roles/${role.id}`, { csrf: me.csrf_token }))
}
