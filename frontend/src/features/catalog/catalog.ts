import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useRef } from 'react'

import {
  api,
  apiAll,
  type Affected,
  type Availability,
  type Calendar,
  type CalendarField,
  type FieldInput,
  type FromTemplate,
  type Me,
  type Resource,
  type Template,
  type WeeklyWindow,
} from '../../shared/api/client'
import { BOOKINGS_KEY } from '../bookings/bookings'

/** Estos cambios pueden dejar reservas fuera de disponibilidad. */
const refreshResources = (client: QueryClient) =>
  Promise.all([
    client.invalidateQueries({ queryKey: RESOURCES_KEY }),
    client.invalidateQueries({ queryKey: BOOKINGS_KEY }),
  ])

const CALENDARS_KEY = ['calendars']
const RESOURCES_KEY = ['resources']
const FIELDS_KEY = ['calendar-fields']
const AVAILABILITY_KEY = ['availability']

export type CalendarValues = Omit<Calendar, 'id' | 'resource_ids'>
export type ResourceValues = Omit<Resource, 'id' | 'has_schedule'>

/** El nombre no basta: dos bodegas pueden tener su propio «Andén 1». */
export function resourceLabel({ name, location }: Pick<Resource, 'name' | 'location'>): string {
  return location ? `${name} · ${location}` : name
}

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
        ? api<Resource & Affected>('PATCH', `/resources/${resource.id}`, {
            body: { ...rest, is_active },
            csrf: me.csrf_token,
          })
        : api<Resource>('POST', '/resources', { body: rest, csrf: me.csrf_token }),
    onSuccess: () => refreshResources(client),
  })
}

export function useSaveAvailability(me: Me, resourceId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (windows: WeeklyWindow[]) =>
      api<Availability & Affected>('PUT', `/resources/${resourceId}/availability`, {
        body: { windows },
        csrf: me.csrf_token,
      }),
    onSuccess: (saved) => {
      client.setQueryData([...AVAILABILITY_KEY, resourceId], saved)
      return refreshResources(client)
    },
  })
}

export function useTemplates() {
  return useQuery({
    queryKey: ['calendar-templates'],
    queryFn: async () => (await api<{ items: Template[] }>('GET', '/calendar-templates')).items,
    staleTime: Infinity,
  })
}

export function useCreateFromTemplate(me: Me) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: FromTemplate) =>
      api<Calendar>('POST', '/calendars/from-template', { body, csrf: me.csrf_token }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: CALENDARS_KEY }),
        client.invalidateQueries({ queryKey: RESOURCES_KEY }),
      ]),
  })
}

type FieldList = { fields: CalendarField[] }

export function useFields(calendarId: string) {
  return useQuery({
    queryKey: [...FIELDS_KEY, calendarId],
    queryFn: async () => (await api<FieldList>('GET', `/calendars/${calendarId}/fields`)).fields,
    // La edición parte de lo guardado; no se reemplaza mientras se escribe.
    refetchOnWindowFocus: false,
    gcTime: 0,
  })
}

export function useSaveFields(me: Me, calendarId: string) {
  return useMutation({
    mutationFn: async (fields: FieldInput[]) =>
      (
        await api<FieldList>('PUT', `/calendars/${calendarId}/fields`, {
          body: { fields },
          csrf: me.csrf_token,
        })
      ).fields,
  })
}
