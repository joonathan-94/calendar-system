/** Contraste WCAG y adaptación del color de marca a cada tema (DR-48). */

type Rgb = [number, number, number]

// La superficie menos favorable de cada tema (ver index.css).
export const WORST_SURFACE = { light: '#f4f5f7', dark: '#1c2230' } as const
const MIN_CONTRAST = 4.5
const STEPS = 200

function toRgb(hex: string): Rgb {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255) as Rgb
}

function toHex(rgb: Rgb): string {
  return `#${rgb
    .map((channel) =>
      Math.round(channel * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  ) as Rgb
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].toSorted((x, y) => x - y) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}

/** Cambia solo la luminosidad HSL: conserva tono y saturación. */
function withLightness(hex: string, lightness: number): string {
  const rgb = toRgb(hex)
  const max = Math.max(...rgb)
  const min = Math.min(...rgb)
  const range = max - min
  const current = (max + min) / 2
  const saturation = range === 0 ? 0 : range / (1 - Math.abs(2 * current - 1))
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation
  return toHex(
    rgb.map((channel) => {
      const position = range === 0 ? 0 : (channel - min) / range
      return lightness - chroma / 2 + position * chroma
    }) as Rgb,
  )
}

/** El color elegido, aclarado u oscurecido lo justo para leerse en el tema. */
export function accentFor(theme: 'light' | 'dark', hex: string): string {
  const surface = WORST_SURFACE[theme]
  if (contrast(hex, surface) >= MIN_CONTRAST) return hex
  const rgb = toRgb(hex)
  const start = (Math.max(...rgb) + Math.min(...rgb)) / 2
  const end = theme === 'light' ? 0 : 1
  for (let step = 1; step <= STEPS; step++) {
    const candidate = withLightness(hex, start + ((end - start) * step) / STEPS)
    if (contrast(candidate, surface) >= MIN_CONTRAST) return candidate
  }
  return theme === 'light' ? '#000000' : '#ffffff'
}
