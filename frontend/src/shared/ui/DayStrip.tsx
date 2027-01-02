import { useEffect, useRef } from 'react'

import { dayParts, formatDay } from '../dates'

/** Días seguidos para elegir de un toque; en pantallas angostas se desliza. */
export function DayStrip({
  label,
  days,
  selected,
  today,
  onSelect,
}: {
  label: string
  days: string[]
  selected: string
  today: string
  onSelect: (day: string) => void
}) {
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Solo mueve la tira: `scrollIntoView` también desplazaría la página.
    const row = strip.current
    const button = row?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (row && button) {
      row.scrollLeft = button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2
    }
  }, [selected])
  return (
    <div
      ref={strip}
      role="group"
      aria-label={label}
      className="relative flex snap-x gap-1 overflow-x-auto sm:gap-1.5 p-0.5"
    >
      {days.map((day) => {
        const [weekday, date] = dayParts(day)
        return (
          <button
            key={day}
            type="button"
            aria-pressed={day === selected}
            onClick={() => onSelect(day)}
            className="pressable border-line bg-surface hover:border-accent aria-pressed:bg-accent aria-pressed:border-accent aria-pressed:text-on-accent focus-visible:outline-accent flex min-h-15 min-w-10 flex-1 sm:min-w-12 snap-start flex-col items-center justify-center rounded-xl border focus-visible:outline-2 focus-visible:-outline-offset-2"
          >
            <span aria-hidden="true" className="text-xs font-medium capitalize">
              {weekday}
            </span>
            <span aria-hidden="true" className="text-lg leading-tight font-bold tabular-nums">
              {date}
            </span>
            {/* El punto marca el día de hoy. */}
            <span
              aria-hidden="true"
              className={`size-1 rounded-full ${day === today ? 'bg-current' : ''}`}
            />
            <span className="sr-only">{formatDay(day)}</span>
          </button>
        )
      })}
    </div>
  )
}
