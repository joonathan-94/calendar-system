import { useQuery } from '@tanstack/react-query'

import { api, type Dashboard } from '../../shared/api/client'
import { BOOKINGS_KEY } from '../bookings/bookings'

const REFRESH_INTERVAL = 60_000

export function useDashboard() {
  return useQuery({
    // Cambia con las reservas: se renueva junto con ellas.
    queryKey: [...BOOKINGS_KEY, 'dashboard'],
    queryFn: () => api<Dashboard>('GET', '/dashboard'),
    refetchInterval: REFRESH_INTERVAL,
  })
}

/** Saludo según la hora local de la empresa. */
export function greetingAt(now: Date, timezone: string): 'morning' | 'afternoon' | 'evening' {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: '2-digit', timeZone: timezone }).format(now),
  )
  if (hour >= 5 && hour < 12) return 'morning'
  return hour >= 12 && hour < 20 ? 'afternoon' : 'evening'
}
