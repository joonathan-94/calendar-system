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
