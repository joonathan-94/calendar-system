import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { api, type Display } from '../../shared/api/client'

const REFRESH_INTERVAL = 30_000

export function useDisplay(calendarId: string, resourceId: string) {
  const query = new URLSearchParams()
  if (calendarId) query.set('calendar_id', calendarId)
  if (resourceId) query.set('resource_id', resourceId)
  const path = `/display${query.size ? `?${query}` : ''}`
  return useQuery({
    queryKey: ['display', path],
    queryFn: async () => {
      const display = await api<Display>('GET', path)
      // El reloj de un televisor puede estar mal: se corrige con la hora del servidor.
      return { ...display, offset: Date.parse(display.now) - Date.now() }
    },
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_INTERVAL,
    refetchIntervalInBackground: true,
    // Sin esto, al caer la red la consulta queda en pausa y no avisa.
    networkMode: 'always',
  })
}

/** El instante actual, que avanza solo. */
export function useNow(offset: number): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now + offset
}
