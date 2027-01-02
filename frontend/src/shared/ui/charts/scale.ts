/** Un máximo redondo y sus marcas: pocas, y siempre en enteros. */
export function niceScale(max: number): { top: number; ticks: number[] } {
  if (max <= 4) return { top: Math.max(1, max), ticks: max <= 1 ? [0, 1] : [0, max] }
  const rough = max / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = Math.max(
    1,
    [1, 2, 5, 10].map((unit) => unit * power).find((unit) => unit >= rough)!,
  )
  const top = Math.ceil(max / step) * step
  return { top, ticks: Array.from({ length: top / step + 1 }, (_, index) => index * step) }
}
