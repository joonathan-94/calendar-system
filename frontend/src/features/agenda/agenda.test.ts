import { describe, expect, it } from 'vitest'

import type { AgendaBooking, AgendaResource } from '../../shared/api/client'
import { bookingSpan, dayScale, nowMinute, openSpans, weekOf } from './agenda'

const booking = (start_at: string, end_at: string) => ({ start_at, end_at }) as AgendaBooking

describe('agenda', () => {
  it('la semana va de lunes a domingo', () => {
    const week = weekOf('2026-05-13')
    expect([week[0], week[6]]).toEqual(['2026-05-11', '2026-05-17'])
    expect(weekOf('2026-05-17')).toEqual(week)
    expect(weekOf('2026-05-11')).toEqual(week)
  })

  it('ubica las reservas por la hora local que envía el servidor', () => {
    expect(bookingSpan(booking('2026-05-11T09:30:00+14:00', '2026-05-11T10:15:00+14:00'))).toEqual({
      start: 570,
      end: 615,
    })
    // Hasta la medianoche, y cruzando un cambio de hora: cuenta la duración real.
    expect(bookingSpan(booking('2026-05-11T23:30:00-04:00', '2026-05-12T00:00:00-04:00')).end).toBe(
      1440,
    )
    expect(bookingSpan(booking('2026-04-04T22:30:00-03:00', '2026-04-04T23:30:00-03:00')).end).toBe(
      1410,
    )
  })

  it('toma el horario del día de la semana', () => {
    const windows = [
      { weekday: 1, start_minute: 540, end_minute: 780 },
      { weekday: 7, start_minute: 600, end_minute: 660 },
    ]
    const resource = { windows } as AgendaResource
    expect(openSpans(resource, '2026-05-11')).toEqual([{ start: 540, end: 780 }])
    expect(openSpans(resource, '2026-05-17')).toEqual([{ start: 600, end: 660 }])
    expect(openSpans(resource, '2026-05-12')).toEqual([])
  })

  it('marca la hora actual solo en el día de cada zona', () => {
    const now = Date.parse('2026-05-12T02:05:00Z')
    expect(nowMinute('2026-05-11', 'America/Santiago', now)).toBe(22 * 60 + 5)
    expect(nowMinute('2026-05-12', 'America/Santiago', now)).toBeNull()
    expect(nowMinute('2026-05-12', 'UTC', now)).toBe(125)
  })

  it('amplía la escala para que la reserva más corta se pueda tocar', () => {
    expect(dayScale([], [])).toEqual({ start: 480, end: 1080, pixels: 1.2 })
    const scale = dayScale([{ start: 545, end: 780 }], [{ start: 770, end: 790 }])
    expect(scale).toEqual({ start: 540, end: 840, pixels: 2.2 })
  })
})
