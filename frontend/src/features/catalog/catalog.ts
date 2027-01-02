import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'

import {
  api,
  apiAll,
  type Availability,
  type Calendar,
  type Me,
  type Resource,
  type WeeklyWindow,
} from '../../shared/api/client'

const CALENDARS_KEY = ['calendars']
const RESOURCES_KEY = ['resources']
const AVAILABILITY_KEY = ['availability']

export type CalendarValues = Omit<Calendar, 'id' | 'resource_ids'>
export type ResourceValues = Omit<Resource, 'id' | 'has_schedule'>

export function useCalendars() {
  return useQuery({ queryKey: CALENDARS_KEY, queryFn: () => apiAll<Calendar>('/calendars') })
}

export function useResources() {
  return useQuery({ queryKey: RESOURCES_KEY, queryFn: () => apiAll<Resource>('/resources') })
}

export function useAvailability(resourceId: string) {
  return useQuery({
    queryKey: [...AVAILABILITY_KEY, resourceId],
    queryFn: () => api<Availability>('GET', `/resources/${resourceId}/availability`),
    // La edición parte de lo guardado; no se reemplaza mientras se escribe.
    refetchOnWindowFocus: false,
    gcTime: 0,
  })
}

/** Guarda el calendario y luego sus recursos. Si falla a la mitad, reintentar no lo duplica. */
export function useSaveCalendar(me: Me, calendar?: Calendar) {
  const client = useQueryClient()
  const id = useRef(calendar?.id)
  const csrf = me.csrf_token
  return useMutation({
    mutationFn: async (input: { values: CalendarValues; resourceIds: string[] }) => {
      const { is_active, ...values } = input.values
      const saved = id.current
        ? await api<Calendar>('PATCH', `/calendars/${id.current}`, {
            body: { ...values, is_active },
            csrf,
          })
        : await api<Calendar>('POST', '/calendars', { body: values, csrf })
      id.current = saved.id
      await api('PUT', `/calendars/${saved.id}/resources`, {
        body: { resource_ids: input.resourceIds },
        csrf,
      })
    },
    onSettled: () => client.invalidateQueries({ queryKey: CALENDARS_KEY }),
  })
}

export function useSaveResource(me: Me, resource?: Resource) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ is_active, ...rest }: ResourceValues) =>
      resource
        ? api<Resource>('PATCH', `/resources/${resource.id}`, {
            body: { ...rest, is_active },
            csrf: me.csrf_token,
          })
        : api<Resource>('POST', '/resources', { body: rest, csrf: me.csrf_token }),
    onSuccess: () => client.invalidateQueries({ queryKey: RESOURCES_KEY }),
  })
}

export function useSaveAvailability(me: Me, resourceId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (windows: WeeklyWindow[]) =>
      api<Availability>('PUT', `/resources/${resourceId}/availability`, {
        body: { windows },
        csrf: me.csrf_token,
      }),
    onSuccess: (saved) => {
      client.setQueryData([...AVAILABILITY_KEY, resourceId], saved)
      return client.invalidateQueries({ queryKey: RESOURCES_KEY })
    },
  })
}
