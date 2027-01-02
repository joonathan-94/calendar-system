import { describe, expect, it } from 'vitest'

import { texts } from '../../shared/i18n/es'
import { copyMonday, describeDays, newSpan, toWeek, toWindows, weekProblem } from './schedule'

const window = (weekday: number, start_minute: number, end_minute: number) => ({
  weekday,
  start_minute,
  end_minute,
})

describe('horario semanal', () => {
  it('convierte en ambos sentidos, incluida la medianoche final', () => {
    const windows = [window(1, 0, 60), window(1, 545, 780), window(7, 1200, 1440)]
    const week = toWeek(windows)

    expect(week[6]).toMatchObject([{ start: '20:00', end: '00:00' }])
    expect(week[0]?.[1]).toMatchObject({ start: '09:05', end: '13:00' })
    expect(toWindows(week)).toEqual(windows)
  })

  it('detecta tramos invertidos, superpuestos y contiguos', () => {
    expect(weekProblem([window(1, 540, 780), window(1, 840, 1080)])).toBeNull()
    expect(weekProblem([window(1, 1200, 1440), window(2, 0, 60)])).toBeNull()
    expect(weekProblem([window(3, 600, 600)])).toEqual({ day: 2, kind: 'order' })
    expect(weekProblem([window(2, 540, 780), window(2, 700, 900)])).toEqual({
      day: 1,
      kind: 'touching',
    })
    expect(weekProblem([window(2, 540, 780), window(2, 780, 900)])?.kind).toBe('touching')
  })

  it('ordena los tramos escritos en desorden', () => {
    const week = toWeek([])
    week[0] = [newSpan('14:00', '18:00'), newSpan('09:00', '13:00')]
    expect(toWindows(week).map(({ start_minute }) => start_minute)).toEqual([540, 840])
  })

  it('describe los días como se dicen', () => {
    expect(describeDays([1, 2, 3, 4, 5], texts.weekdays)).toBe('Lunes a viernes')
    expect(describeDays([6], texts.weekdays)).toBe('Sábado')
    expect(describeDays([6, 7], texts.weekdays)).toBe('Sábado y domingo')
  })

  it('copia el lunes sin tocar el fin de semana', () => {
    const copied = toWindows(copyMonday(toWeek([window(1, 540, 1080), window(6, 600, 720)])))
    expect(copied.map(({ weekday }) => weekday)).toEqual([1, 2, 3, 4, 5, 6])
    expect(copied[5]).toEqual(window(6, 600, 720))
  })
})
