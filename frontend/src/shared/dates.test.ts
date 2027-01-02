import { describe, expect, it } from 'vitest'

import { formatDay, formatTimes, today } from './dates'

describe('fechas', () => {
  it('usa la zona indicada y no la del equipo', () => {
    const now = new Date('2026-05-12T02:00:00Z')
    expect(today('America/Santiago', now)).toBe('2026-05-11')
    expect(today('UTC', now)).toBe('2026-05-12')
    expect(formatDay('2026-05-11')).toMatch(/lunes.* 11 de mayo de 2026/)
    expect(
      formatTimes('2026-05-11T23:00:00-04:00', '2026-05-12T00:00:00-04:00', 'America/Santiago'),
    ).toBe('23:00 – 00:00')
  })
})
