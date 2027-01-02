import { useState } from 'react'

import { texts } from '../../i18n/es'

const t = texts.charts
const STEPS = 5

const tone = (level: number) =>
  level === 0
    ? 'color-mix(in srgb, var(--text) 5%, var(--surface))'
    : `color-mix(in oklab, var(--accent) ${12 + (level / STEPS) * 88}%, var(--surface))`

/** Cuánto hay en cada hora de la semana: un solo color, de menos a más. */
export function Heatmap({
  caption,
  rows,
  hours,
  describe,
}: {
  caption: string
  rows: { label: string; values: number[] }[]
  hours: number[]
  describe: (row: string, hour: number, value: number) => string
}) {
  const [active, setActive] = useState<string | null>(null)
  const max = Math.max(1, ...rows.flatMap(({ values }) => values))
  const level = (value: number) => (value === 0 ? 0 : Math.ceil((value / max) * STEPS))
  return (
    <div className="space-y-3">
      <div
        role="region"
        aria-label={caption}
        tabIndex={0}
        className="focus-visible:outline-accent relative overflow-x-auto rounded focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <table
          className="w-full table-fixed border-separate border-spacing-0.5 text-xs"
          style={{ minWidth: `${2.5 + hours.length * 1.5}rem` }}
          onPointerLeave={() => setActive(null)}
        >
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              <td className="w-9" />
              {hours.map((hour, index) => (
                <th key={hour} scope="col" className="text-muted font-normal">
                  <span className={index % 2 === 0 ? '' : 'sr-only'}>{hour}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ label, values }) => (
              <tr key={label}>
                <th scope="row" className="text-muted text-left font-normal">
                  {label.slice(0, 3)}
                </th>
                {values.map((value, index) => (
                  <td
                    key={index}
                    onPointerEnter={() => setActive(describe(label, hours[index]!, value))}
                    onPointerDown={() => setActive(describe(label, hours[index]!, value))}
                    className="hover:outline-text h-7 rounded-[5px] hover:outline-2 print:[print-color-adjust:exact]"
                    style={{ background: tone(level(value)) }}
                  >
                    <span className="sr-only">{value}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="text-muted flex min-h-6 flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
        <p className={`text-text font-medium ${active ? '' : 'print:hidden'}`}>
          {active ?? t.point}
        </p>
        <p aria-hidden="true" className="flex items-center gap-1">
          {t.less}
          {Array.from({ length: STEPS + 1 }, (_, index) => (
            <span
              key={index}
              className="size-3.5 rounded-[4px] print:[print-color-adjust:exact]"
              style={{ background: tone(index) }}
            />
          ))}
          {t.more}
        </p>
      </div>
    </div>
  )
}
