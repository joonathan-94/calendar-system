import type { WeeklyWindow } from '../../shared/api/client'

/** Un tramo tal como se escribe en el formulario, con horas `HH:MM`. */
export type Span = { id: number; start: string; end: string }
/** Los tramos de lunes a domingo. */
export type Week = Span[][]
export type WeekProblem = { day: number; kind: 'order' | 'touching' }

const DAY_MINUTES = 1440
let nextId = 0

export function newSpan(start = '', end = ''): Span {
  return { id: nextId++, start, end }
}

export function toTime(minutes: number): string {
  const value = minutes % DAY_MINUTES
  return [Math.floor(value / 60), value % 60].map((part) => String(part).padStart(2, '0')).join(':')
}

export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number) as [number, number]
  return hours * 60 + minutes
}

export function toWeek(windows: WeeklyWindow[]): Week {
  return Array.from({ length: 7 }, (_, day) =>
    windows
      .filter(({ weekday }) => weekday === day + 1)
      .map((window) => newSpan(toTime(window.start_minute), toTime(window.end_minute))),
  )
}

/** Un término a las 00:00 es la medianoche al final del día. */
export function toWindows(week: Week): WeeklyWindow[] {
  return week.flatMap((spans, day) =>
    spans
      .map(({ start, end }) => ({
        weekday: day + 1,
        start_minute: toMinutes(start),
        end_minute: toMinutes(end) || DAY_MINUTES,
      }))
      .toSorted((a, b) => a.start_minute - b.start_minute),
  )
}

/** El primer error de la semana, con las mismas reglas del servidor (DR-13). */
export function weekProblem(windows: WeeklyWindow[]): WeekProblem | null {
  for (const [index, window] of windows.entries()) {
    const day = window.weekday - 1
    if (window.end_minute <= window.start_minute) return { day, kind: 'order' }
    const previous = windows[index - 1]
    if (previous?.weekday === window.weekday && window.start_minute <= previous.end_minute) {
      return { day, kind: 'touching' }
    }
  }
  return null
}

/** Describe días seguidos como rango: «Lunes a viernes». */
export function describeDays(weekdays: number[], names: string[]): string {
  const name = (weekday: number) => names[weekday - 1]!
  const first = weekdays[0]!
  const last = weekdays.at(-1)!
  const consecutive = last - first === weekdays.length - 1
  if (weekdays.length > 2 && consecutive) return `${name(first)} a ${name(last).toLowerCase()}`
  return weekdays.map((day, index) => (index ? name(day).toLowerCase() : name(day))).join(' y ')
}

/** Repite el lunes de martes a viernes. */
export function copyMonday(week: Week): Week {
  return week.map((spans, day) =>
    day >= 1 && day <= 4 ? week[0]!.map(({ start, end }) => newSpan(start, end)) : spans,
  )
}
