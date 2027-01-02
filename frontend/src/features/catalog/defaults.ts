import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, type CalendarDefaults, type Me } from '../../shared/api/client'

const DEFAULTS_KEY = ['calendar-defaults']

/** Lo que la empresa propone al crear un calendario. */
export function useCalendarDefaults(enabled = true) {
  return useQuery({
    queryKey: DEFAULTS_KEY,
    queryFn: () => api<CalendarDefaults>('GET', '/calendar-defaults'),
    refetchOnWindowFocus: false,
    enabled,
  })
}

export function useSaveCalendarDefaults(me: Me) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: CalendarDefaults) =>
      api<CalendarDefaults>('PUT', '/calendar-defaults', { body, csrf: me.csrf_token }),
    onSuccess: (saved) => client.setQueryData(DEFAULTS_KEY, saved),
  })
}
