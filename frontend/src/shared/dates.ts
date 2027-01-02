const LOCALE = 'es-CL'

/** La fecha de hoy (`AAAA-MM-DD`) en una zona horaria. */
export function today(timezone: string, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(now)
}

/** Un día sin hora. El mediodía UTC evita que la zona del equipo lo cambie. */
export function formatDay(day: string): string {
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: 'full', timeZone: 'UTC' }).format(
    new Date(`${day}T12:00:00Z`),
  )
}

/** «lunes, 11 de may», para títulos angostos. */
export function formatShortDay(day: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${day}T12:00:00Z`))
}

/** «lun» y «9», para una casilla angosta. */
export function dayParts(day: string): [weekday: string, date: string] {
  const date = new Date(`${day}T12:00:00Z`)
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(LOCALE, { ...options, timeZone: 'UTC' }).format(date)
  return [format({ weekday: 'short' }).replace('.', ''), format({ day: 'numeric' })]
}

/** «09:00 – 09:30» en la zona del recurso. */
export function formatTimes(start: string, end: string, timezone: string): string {
  const format = new Intl.DateTimeFormat(LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: timezone,
  })
  return `${format.format(new Date(start))} – ${format.format(new Date(end))}`
}

/** «09:05» de un instante, en la zona indicada. */
export function formatTime(instant: number, timezone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: timezone,
  }).format(instant)
}

/** Fecha y hora breves de un instante, en la zona indicada. */
export function formatInstant(instant: string, timezone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    dateStyle: 'medium',
    timeStyle: 'short',
    hourCycle: 'h23',
    timeZone: timezone,
  }).format(new Date(instant))
}

const DAY = 24 * 60 * 60 * 1000

export function addDays(day: string, count: number): string {
  return new Date(Date.parse(day) + count * DAY).toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY)
}

const inUtc = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(LOCALE, { ...options, timeZone: 'UTC' }).format(
    new Date(`${day}T12:00:00Z`),
  )

/** «lun 4», para el pie de una columna. */
export const formatWeekday = (day: string) =>
  `${inUtc(day, { weekday: 'short' }).replace('.', '')} ${inUtc(day, { day: 'numeric' })}`

/** «4 ene». */
export const formatDate = (day: string) => inUtc(day, { day: 'numeric', month: 'short' })

/** «enero de 2027». */
export const formatMonth = (day: string) => inUtc(day, { month: 'long', year: 'numeric' })
