import { keepPreviousData, useQuery } from '@tanstack/react-query'

import {
  api,
  type Agenda,
  type AgendaBooking,
  type AgendaResource,
  type AvailabilityBlock,
} from '../../shared/api/client'
import { addDays } from '../../shared/dates'
import { BOOKINGS_KEY } from '../bookings/bookings'
import { toMinutes } from '../catalog/schedule'

export type AgendaView = 'day' | 'week'
/** Lo que se está viendo. Vive en la dirección: se puede volver atrás o compartir. */
export type AgendaSearch = {
  day: string
  view: AgendaView
  calendarId: string
  resourceId: string
}

const DAY_MINUTES = 1440
const REFRESH_INTERVAL = 60_000

/** De lunes a domingo, la semana que contiene el día. */
export function weekOf(day: string): string[] {
  const weekday = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7
  return Array.from({ length: 7 }, (_, index) => addDays(day, index - weekday))
}

export function useAgenda({ day, view, calendarId, resourceId }: AgendaSearch) {
  const days = view === 'week' ? weekOf(day) : [day]
  const query = new URLSearchParams({ from: days[0]!, to: days.at(-1)! })
  if (calendarId) query.set('calendar_id', calendarId)
  if (resourceId) query.set('resource_id', resourceId)
  const path = `/agenda?${query}`
  return useQuery({
    // Cambia con las reservas: se renueva junto con ellas.
    queryKey: [...BOOKINGS_KEY, path],
    queryFn: () => api<Agenda>('GET', path),
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_INTERVAL,
  })
}

/** Un tramo del día en minutos de la hora local del recurso. */
export type Span = { start: number; end: number }

/** El servidor envía la hora local: se lee tal cual, sin pasar por la zona del equipo. */
export const localDay = (instant: string) => instant.slice(0, 10)
const localMinute = (instant: string) => toMinutes(instant.slice(11, 16))

export function bookingSpan({ start_at, end_at }: AgendaBooking): Span {
  const start = localMinute(start_at)
  const length = (Date.parse(end_at) - Date.parse(start_at)) / 60_000
  return { start, end: Math.min(start + length, DAY_MINUTES) }
}

export function openSpans({ windows }: AgendaResource, day: string): Span[] {
  const weekday = weekOf(day).indexOf(day) + 1
  return windows
    .filter((window) => window.weekday === weekday)
    .map(({ start_minute, end_minute }) => ({ start: start_minute, end: end_minute }))
}

export const blocksOn = (blocks: AvailabilityBlock[], day: string) =>
  blocks.filter(({ starts_on, ends_on }) => starts_on <= day && day <= ends_on)

export const blockSpan = ({ start_minute, end_minute }: AvailabilityBlock): Span => ({
  start: start_minute ?? 0,
  end: end_minute ?? DAY_MINUTES,
})

export const bookingsOn = ({ bookings }: Agenda, day: string, calendarId: string) =>
  bookings.filter(
    ({ start_at, calendar_id }) =>
      localDay(start_at) === day && (calendarId === '' || calendar_id === calendarId),
  )

/** Minuto actual en la zona del recurso, o null si allí no es ese día. */
export function nowMinute(day: string, timezone: string, now: number): number | null {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: timezone,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(now)
  return parts.startsWith(day) ? toMinutes(parts.slice(11, 16)) : null
}

const DEFAULT_HOURS: Span = { start: 8 * 60, end: 18 * 60 }
/** Alto mínimo de una tarjeta, cómodo para el dedo (docs/09 §5). */
const MIN_CARD = 44
const MIN_SCALE = 1.2

/** Horas completas que abarcan todo lo del día, y píxeles por minuto para que quepa. */
export function dayScale(open: Span[], booked: Span[]): Span & { pixels: number } {
  const all = [...open, ...booked]
  const hours =
    all.length === 0
      ? DEFAULT_HOURS
      : {
          start: Math.floor(Math.min(...all.map(({ start }) => start)) / 60) * 60,
          end: Math.ceil(Math.max(...all.map(({ end }) => end)) / 60) * 60,
        }
  const shortest = Math.min(DAY_MINUTES, ...booked.map(({ start, end }) => end - start))
  return { ...hours, pixels: Math.max(MIN_SCALE, MIN_CARD / shortest) }
}
