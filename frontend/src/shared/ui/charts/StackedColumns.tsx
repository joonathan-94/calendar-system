import { useState, type KeyboardEvent } from 'react'

import { formatNumber } from '../../format'
import { niceScale } from './scale'

export type Series = { key: string; label: string; color: string }
export type Column = {
  key: string
  /** Al pie; vacío si no cabe. */
  label: string
  /** Completo, en el detalle. */
  title: string
  values: Record<string, number>
}

const HEIGHT = 'h-56'

/**
 * Columnas apiladas con un solo eje. El detalle aparece al pasar el cursor, al tocar o con
 * las flechas del teclado.
 */
export function StackedColumns({
  label,
  series,
  columns,
  totalLabel,
}: {
  label: string
  series: Series[]
  columns: Column[]
  totalLabel: string
}) {
  const [active, setActive] = useState<number | null>(null)
  const totals = columns.map(({ values }) => series.reduce((sum, { key }) => sum + values[key]!, 0))
  const { top, ticks } = niceScale(Math.max(0, ...totals))
  const shown = active === null ? undefined : columns[active]
  // Se rotula una de cada tantas para que no se encimen.
  const every = Math.ceil(columns.length / 6)

  function move(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (step === undefined) return
    event.preventDefault()
    setActive((current) => {
      const next = current === null ? (step > 0 ? 0 : columns.length - 1) : current + step
      return Math.min(columns.length - 1, Math.max(0, next))
    })
  }

  return (
    <div className="relative space-y-4">
      <p role="status" className="sr-only">
        {shown &&
          [
            shown.title,
            ...series.map(({ key, label: name }) => `${name}: ${shown.values[key]}`),
          ].join(', ')}
      </p>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {series.map(({ key, label: name, color }) => (
          <li key={key} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-3 rounded-[4px] print:[print-color-adjust:exact]"
              style={{ background: color }}
            />
            {name}
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <div aria-hidden="true" className={`text-muted relative w-9 text-xs ${HEIGHT}`}>
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 translate-y-1/2 tabular-nums"
              style={{ bottom: `${(tick / top) * 100}%` }}
            >
              {formatNumber(tick)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div
            role="group"
            aria-label={label}
            tabIndex={0}
            onKeyDown={move}
            onBlur={() => setActive(null)}
            onPointerLeave={() => setActive(null)}
            className={`focus-visible:outline-accent relative rounded focus-visible:outline-2 focus-visible:outline-offset-4 ${HEIGHT}`}
          >
            {ticks.map((tick) => (
              <div
                key={tick}
                className={`absolute inset-x-0 border-t ${tick === 0 ? 'border-control' : 'border-line'}`}
                style={{ bottom: `${(tick / top) * 100}%` }}
              />
            ))}
            <div className="absolute inset-0 flex">
              {columns.map((column, index) => (
                // Se apunta toda la franja, no solo la barra.
                <div
                  key={column.key}
                  onPointerEnter={() => setActive(index)}
                  onPointerDown={() => setActive(index)}
                  className={`flex h-full min-w-0 flex-1 items-end justify-center px-px ${index === active ? 'bg-hover rounded-t-md' : ''}`}
                >
                  <div
                    className="grow-up flex w-full max-w-6 flex-col-reverse gap-0.5 overflow-hidden rounded-t-[4px] print:[print-color-adjust:exact]"
                    style={{ height: `${(totals[index]! / top) * 100}%` }}
                  >
                    {series.map(
                      ({ key, color }) =>
                        column.values[key]! > 0 && (
                          <div
                            key={key}
                            style={{
                              background: color,
                              flexGrow: column.values[key],
                              flexBasis: 0,
                            }}
                          />
                        ),
                    )}
                  </div>
                </div>
              ))}
            </div>
            {shown && (
              <div
                className="fade-in bg-raised border-line shadow-pop pointer-events-none absolute bottom-full z-20 mb-2 w-max max-w-60 rounded-xl border p-3 text-sm"
                style={tipPlace((active! + 0.5) / columns.length)}
              >
                <p className="font-semibold first-letter:uppercase">{shown.title}</p>
                <ul className="mt-1.5 space-y-0.5">
                  {series.map(({ key, label: name, color }) => (
                    <li key={key} className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="h-3 w-1 rounded-full"
                        style={{ background: color }}
                      />
                      <span className="text-muted flex-1">{name}</span>
                      <span className="pl-4 font-semibold tabular-nums">
                        {formatNumber(shown.values[key]!)}
                      </span>
                    </li>
                  ))}
                  <li className="border-line flex gap-2 border-t pt-1">
                    <span className="flex-1">{totalLabel}</span>
                    <span className="font-semibold tabular-nums">
                      {formatNumber(totals[active!]!)}
                    </span>
                  </li>
                </ul>
              </div>
            )}
          </div>
          <div aria-hidden="true" className="text-muted mt-2 flex text-xs">
            {columns.map((column, index) => (
              <span key={column.key} className="flex min-w-0 flex-1 justify-center">
                {index % every === 0 && (
                  // En el teléfono cabe la mitad.
                  <span
                    className={`whitespace-nowrap ${columns.length > 4 && index % (every * 2) !== 0 ? 'max-sm:hidden' : ''}`}
                  >
                    {column.label}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Centrado sobre la columna, sin salirse por los lados. */
function tipPlace(position: number) {
  if (position < 0.25) return { left: 0 }
  if (position > 0.75) return { right: 0 }
  return { left: `${position * 100}%`, transform: 'translateX(-50%)' }
}
