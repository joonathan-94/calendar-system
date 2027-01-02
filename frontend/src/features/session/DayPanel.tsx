import { useState } from 'react'

import { texts } from '../../shared/i18n/es'

const FIRST_HOUR = 8
const LAST_HOUR = 20
const HOURS = [8, 10, 12, 14, 16, 18]
/** Una jornada de ejemplo: cada columna es un recurso; cada par, desde qué hora y cuántas. */
const COLUMNS: [start: number, hours: number][][] = [
  [
    [8.5, 1.5],
    [10.5, 1],
    [14, 2],
    [17, 1.5],
  ],
  [
    [9, 2.5],
    [12, 1],
    [15, 1.5],
  ],
  [
    [8, 1],
    [9.5, 1.5],
    [13, 2],
    [16, 1],
    [17.5, 2],
  ],
  [
    [10, 1.5],
    [14.5, 1],
    [16, 2.5],
  ],
]

const place = (hour: number) => `${((hour - FIRST_HOUR) / (LAST_HOUR - FIRST_HOUR)) * 100}%`

/** El día de trabajo como se ve en la agenda, con la línea en la hora actual. */
export function DayPanel() {
  const [now] = useState(() => {
    const date = new Date()
    const hour = date.getHours() + date.getMinutes() / 60
    return Math.min(Math.max(hour, FIRST_HOUR + 0.3), LAST_HOUR - 0.3)
  })
  return (
    <div className="day-panel relative hidden flex-col justify-between overflow-hidden p-10 lg:flex xl:p-14">
      <div aria-hidden="true" className="relative min-h-0 flex-1">
        {HOURS.map((hour) => (
          <div
            key={hour}
            style={{ top: place(hour) }}
            className="absolute inset-x-0 flex items-center gap-3 text-xs text-white/55 tabular-nums"
          >
            {String(hour).padStart(2, '0')}:00
            <span className="h-px flex-1 bg-white/12" />
          </div>
        ))}
        <div className="absolute inset-y-0 right-0 left-14 grid grid-cols-4 gap-3">
          {COLUMNS.map((blocks, column) => (
            <div key={column} className="relative">
              {blocks.map(([start, hours], index) => {
                // Lo que ya pasó queda lleno; lo que viene, apenas insinuado.
                const past = start + hours <= now
                const current = !past && start <= now
                return (
                  <div
                    key={start}
                    style={{
                      top: place(start),
                      height: `calc(${(hours / (LAST_HOUR - FIRST_HOUR)) * 100}% - 4px)`,
                      animationDelay: `${150 + (start - FIRST_HOUR) * 70 + index * 20}ms`,
                    }}
                    className={`day-block absolute inset-x-0 rounded-lg ${
                      current
                        ? 'bg-white shadow-lg'
                        : past
                          ? 'bg-white/32'
                          : 'border border-white/25 bg-white/8'
                    }`}
                  />
                )
              })}
            </div>
          ))}
        </div>
        <div
          style={{ top: place(now) }}
          className="day-now absolute right-0 left-12 h-0.5 bg-[var(--now)]"
        >
          <span className="absolute -top-[5px] -left-1.5 size-3 rounded-full bg-[var(--now)]" />
        </div>
      </div>
      <div className="relative mt-10">
        <p className="text-4xl leading-tight font-bold tracking-tight text-balance xl:text-5xl">
          {texts.login.motto}
        </p>
        <p className="mt-3 max-w-md text-lg text-white/80">{texts.login.mottoHint}</p>
      </div>
    </div>
  )
}
