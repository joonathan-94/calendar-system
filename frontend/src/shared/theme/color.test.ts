import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { WORST_SURFACE, accentFor, contrast } from './color'

const css = readFileSync('src/index.css', 'utf8')
const ON_ACCENT = { light: '#ffffff', dark: '#0d1526' } as const
const THEMES = ['light', 'dark'] as const

describe('TC-BRAND: color legible', () => {
  it('calcula el contraste de referencia', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21)
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
  })

  it.each([
    '#ffffff',
    '#000000',
    '#ffff00',
    '#ff0000',
    '#00ff00',
    '#0000ff',
    '#808080',
    '#1d4ed8',
    '#f9a8d4',
  ])('adapta %s a ambos temas', (color) => {
    for (const theme of THEMES) {
      const accent = accentFor(theme, color)
      expect(accent).toMatch(/^#[0-9a-f]{6}$/)
      expect(contrast(accent, WORST_SURFACE[theme])).toBeGreaterThanOrEqual(4.5)
      expect(contrast(accent, ON_ACCENT[theme])).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('no toca un color que ya es legible', () => {
    expect(accentFor('light', '#1d4ed8')).toBe('#1d4ed8')
  })

  it('distingue los colores de calendario en ambos temas', () => {
    const colors = [...css.matchAll(/--cal-\w+: (#\w{6});/g)].map(([, color]) => color!)
    expect(colors).toHaveLength(16)
    colors.forEach((color, index) => {
      const surface = WORST_SURFACE[index < 8 ? 'light' : 'dark']
      expect(contrast(color, surface)).toBeGreaterThanOrEqual(3)
    })
  })

  it('usa las mismas superficies que la hoja de estilos', () => {
    for (const color of [...Object.values(WORST_SURFACE), ...Object.values(ON_ACCENT)]) {
      expect(css).toContain(color)
    }
  })

  it.each([
    [":root[data-tone='warm'][data-theme='light']", ['#f0eadc', '#f9f5ea']],
    [":root[data-tone='warm'][data-theme='dark']", ['#16130f', '#28231b']],
    [':root,\n[data-theme', ['#eef1f6', '#fbfcfe']],
    ["  [data-theme='dark'] {", ['#0e131d', '#1e2534']],
  ])('el texto de %s se lee sobre sus fondos', (selector, surfaces) => {
    const start = css.indexOf(selector)
    const block = css.slice(start, css.indexOf('}', start))
    for (const name of ['text', 'muted']) {
      const color = new RegExp(`--${name}: (#\\w{6});`).exec(block)![1]!
      for (const surface of surfaces) {
        expect(block).toContain(surface)
        expect(contrast(color, surface)).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('no permite que la marca cambie los colores de estado', () => {
    for (const name of ['ok', 'danger']) {
      for (const [, value] of css.matchAll(new RegExp(`--${name}: (.+);`, 'g'))) {
        expect(value).toMatch(/^#/)
      }
    }
  })
})
