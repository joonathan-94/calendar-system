import { describe, expect, it } from 'vitest'

import { niceScale } from '../../shared/ui/charts/scale'
import { bucketsOf, groupingFor, presetRange, weekHours } from './reports'

const counts = { total: 1, confirmed: 0, completed: 1, no_show: 0, cancelled: 0 }

describe('TC-REP: período', () => {
  it.each([
    ['7', '2026-03-09', '2026-03-15'],
    ['mes', '2026-03-01', '2026-03-15'],
    ['mes-pasado', '2026-02-01', '2026-02-28'],
    ['anio', '2026-01-01', '2026-03-15'],
    ['proximos', '2026-03-15', '2026-04-13'],
  ] as const)('%s', (preset, from, to) => {
    expect(presetRange(preset, '2026-03-15')).toEqual({ from, to })
  })

  it('el mes pasado de enero es diciembre', () => {
    expect(presetRange('mes-pasado', '2027-01-02')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    })
  })

  it('agrupa más mientras más largo', () => {
    expect(groupingFor({ from: '2026-01-01', to: '2026-01-31' })).toBe('day')
    expect(groupingFor({ from: '2026-01-01', to: '2026-02-01' })).toBe('week')
    expect(groupingFor({ from: '2026-01-01', to: '2026-12-31' })).toBe('month')
  })

  it('completa los días sin reservas y no pierde ninguna al agrupar', () => {
    const days = ['2026-01-01', '2026-01-05', '2026-02-10'].map((day) => ({ day, ...counts }))
    const sum = (range: { from: string; to: string }) =>
      bucketsOf(days, range).map(({ values }) => values.completed)

    expect(sum({ from: '2026-01-01', to: '2026-01-05' })).toEqual([1, 0, 0, 0, 1])
    // La primera semana comienza el jueves y la última termina el martes.
    expect(sum({ from: '2026-01-01', to: '2026-02-10' })).toEqual([1, 1, 0, 0, 0, 0, 1])
    expect(sum({ from: '2026-01-01', to: '2026-12-31' }).slice(0, 3)).toEqual([2, 1, 0])
  })
})

it('reúne las horas de la semana entre la primera y la última', () => {
  const { hours, values } = weekHours([
    { weekday: 1, hour: 9, total: 3 },
    { weekday: 7, hour: 11, total: 2 },
  ])
  expect(hours).toEqual([9, 10, 11])
  expect(values[0]).toEqual([3, 0, 0])
  expect(values[6]).toEqual([0, 0, 2])
})

it.each([
  [0, 1],
  [3, 3],
  [19, 20],
  [101, 150],
  [1234, 1500],
])('el eje llega a un número redondo: %i', (max, top) => {
  const scale = niceScale(max)
  expect(scale.top).toBe(top)
  expect(scale.ticks.length).toBeLessThanOrEqual(6)
})
