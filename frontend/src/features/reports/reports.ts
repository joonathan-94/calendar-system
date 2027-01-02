import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'

import { api, download, type Report } from '../../shared/api/client'
import { addDays, daysBetween, formatDate, formatDay, formatMonth } from '../../shared/dates'
import { weekOf } from '../agenda/agenda'
import { BOOKINGS_KEY } from '../bookings/bookings'

/** El servidor admite hasta un año por reporte. */
export const MAX_DAYS = 366

export const PRESETS = ['7', '30', '90', 'mes', 'mes-pasado', 'anio', 'proximos'] as const
export type Preset = (typeof PRESETS)[number]
export type Range = { from: string; to: string }

/** Las fechas de un período que se mueve con el día de hoy. */
export function presetRange(preset: Preset, today: string): Range {
  const month = `${today.slice(0, 7)}-01`
  switch (preset) {
    case 'mes':
      return { from: month, to: today }
    case 'mes-pasado': {
      const last = addDays(month, -1)
      return { from: `${last.slice(0, 7)}-01`, to: last }
    }
    case 'anio':
      return { from: `${today.slice(0, 4)}-01-01`, to: today }
    case 'proximos':
      return { from: today, to: addDays(today, 29) }
    default:
      return { from: addDays(today, 1 - Number(preset)), to: today }
  }
}

export type ReportSearch = Range & { calendarId: string; resourceId: string }

function toQuery({ from, to, calendarId, resourceId }: ReportSearch): string {
  const query = new URLSearchParams({ from, to })
  if (calendarId) query.set('calendar_id', calendarId)
  if (resourceId) query.set('resource_id', resourceId)
  return String(query)
}

export function useReport(search: ReportSearch, enabled: boolean) {
  const path = `/reports/summary?${toQuery(search)}`
  return useQuery({
    // Cambia con las reservas: se renueva junto con ellas.
    queryKey: [...BOOKINGS_KEY, path],
    queryFn: () => api<Report>('GET', path),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    enabled,
  })
}

export type ExportFormat = 'report.xlsx' | 'bookings.csv'

export function useExport(search: ReportSearch) {
  return useMutation({
    mutationFn: (format: ExportFormat) => download(`/reports/${format}?${toQuery(search)}`),
  })
}

export type Counts = Pick<
  Report['days'][number],
  'confirmed' | 'completed' | 'no_show' | 'cancelled'
>
export type Bucket = { key: string; label: string; title: string; values: Counts }

const DAILY = 31
const WEEKLY = 120
const none = (): Counts => ({ confirmed: 0, completed: 0, no_show: 0, cancelled: 0 })

export type Grouping = 'day' | 'week' | 'month'
export function groupingFor({ from, to }: Range): Grouping {
  const days = daysBetween(from, to) + 1
  if (days <= DAILY) return 'day'
  return days <= WEEKLY ? 'week' : 'month'
}

/** Todos los días del período, también los vacíos, reunidos para que se alcancen a leer. */
export function bucketsOf(days: Report['days'], range: Range): Bucket[] {
  const grouping = groupingFor(range)
  const found = new Map(days.map((item) => [item.day, item]))
  const buckets = new Map<string, Bucket & { last: string }>()
  for (let day = range.from; day <= range.to; day = addDays(day, 1)) {
    const key = grouping === 'day' ? day : grouping === 'week' ? weekOf(day)[0]! : day.slice(0, 7)
    const bucket = buckets.get(key) ?? {
      key,
      label: grouping === 'month' ? formatMonth(day).slice(0, 3) : formatDate(day),
      title: day,
      last: day,
      values: none(),
    }
    bucket.last = day
    const counts = found.get(day)
    if (counts) {
      for (const status of Object.keys(bucket.values) as (keyof Counts)[]) {
        bucket.values[status] += counts[status]
      }
    }
    buckets.set(key, bucket)
  }
  return [...buckets.values()].map(({ last, ...bucket }) => ({
    ...bucket,
    title:
      grouping === 'day'
        ? formatDay(last)
        : grouping === 'month'
          ? formatMonth(last)
          : `${formatDate(bucket.title)} – ${formatDate(last)}`,
  }))
}

/** Una fila por día de la semana y las horas entre la primera y la última con reservas. */
export function weekHours(hours: Report['hours']): { hours: number[]; values: number[][] } {
  const used = hours.map(({ hour }) => hour)
  const first = Math.min(...used)
  const range = Array.from({ length: Math.max(...used) - first + 1 }, (_, index) => first + index)
  const found = new Map(hours.map(({ weekday, hour, total }) => [`${weekday} ${hour}`, total]))
  return {
    hours: range,
    values: [1, 2, 3, 4, 5, 6, 7].map((weekday) =>
      range.map((hour) => found.get(`${weekday} ${hour}`) ?? 0),
    ),
  }
}
