import { useQuery } from '@tanstack/react-query'

import { api, type Slot } from '../../shared/api/client'

export type SlotSearch = {
  calendarId: string
  resourceId: string
  blocks: number
  day: string
  /** Al reprogramar, el horario actual de la reserva cuenta como libre. */
  bookingId?: string
}

/** Los cupos de un día o, sin día, los próximos. */
export function useSlots({ calendarId, resourceId, blocks, bookingId }: SlotSearch, day?: string) {
  const query = new URLSearchParams({ blocks: String(blocks) })
  if (resourceId) query.set('resource_id', resourceId)
  if (bookingId) query.set('booking_id', bookingId)
  if (day !== undefined) {
    query.set('from', day)
    query.set('to', day)
  }
  const path = `/calendars/${calendarId}/${day === undefined ? 'next-slots' : 'slots'}?${query}`
  return useQuery({
    queryKey: ['slots', path],
    queryFn: async () => (await api<{ items: Slot[] }>('GET', path)).items,
    // Mostrar un resultado anterior ofrecería horas que ya se ocuparon o bloquearon.
    gcTime: 0,
    // Un campo de fecha a medio escribir queda vacío.
    enabled: day !== '',
  })
}
