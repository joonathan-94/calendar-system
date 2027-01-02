import { useLayoutEffect, useRef } from 'react'

import type { Agenda, AgendaBooking, AgendaResource } from '../../shared/api/client'
import { formatTime } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { SCALE, useReading } from '../../shared/theme/reading'
import { useMediaQuery } from '../../shared/ui/media'
import { resourceLabel } from '../catalog/catalog'
import { toTime } from '../catalog/schedule'
import {
  blockSpan,
  blocksOn,
  bookingSpan,
  dayScale,
  localDay,
  nowMinute,
  openSpans,
  type Span,
} from './agenda'
import { CompactCard } from './CompactCard'

const t = texts.agenda
/** Alto desde el que cabe una tercera línea. */
const ROOMY = 64
/** Minutos entre la línea de una hora y el centro de su rótulo, que va debajo. */
const LABEL_MIDDLE = 9
/** Los televisores 4K agrandan todo en proporción al ancho (ver index.css). */
const TELEVISION = '(min-width: 188rem)'

/** Una columna por recurso, con el alto según la duración. Lo cerrado queda sombreado. */
export function DayGrid({
  agenda,
  day,
  now,
  calendarId,
  companyTimezone,
  highlight,
  onOpen,
}: {
  agenda: Agenda
  day: string
  now: number
  calendarId: string
  companyTimezone: string
  /** La reserva de la que se viene, para encontrarla de un vistazo. */
  highlight?: string
  onOpen: (booking: AgendaBooking) => void
}) {
  const bookings = agenda.bookings.filter(({ start_at }) => localDay(start_at) === day)
  // Con la letra más grande las tarjetas crecen igual, para que su texto siga cabiendo.
  const television = useMediaQuery(TELEVISION)
  const scale = SCALE[useReading().size] * (television ? (window.innerWidth * 0.008334) / 16 : 1)
  const {
    start,
    end,
    pixels: base,
  } = dayScale(
    agenda.resources.flatMap((resource) => openSpans(resource, day)),
    bookings.map(bookingSpan),
  )
  const pixels = base * scale
  const hours = Array.from({ length: (end - start) / 60 + 1 }, (_, index) => start + index * 60)
  const height = (end - start) * pixels
  const place = (span: Span) => {
    const top = Math.max(span.start, start)
    return {
      top: (top - start) * pixels,
      height: Math.max(0, Math.min(span.end, end) - top) * pixels,
    }
  }

  const noteOf = (resource: AgendaResource) =>
    [
      resource.timezone !== companyTimezone && texts.slots.timezone(resource.timezone),
      openSpans(resource, day).length === 0 && t.closed,
    ]
      .filter(Boolean)
      .join(' · ')
  // El encabezado mide lo mismo en todas las columnas y no deja líneas vacías.
  const { resources } = agenda
  const located = resources.some(({ location }) => location)
  const noted = resources.some((resource) => noteOf(resource))
  const headerHeight = ['h-8', 'h-13', 'h-18'][Number(located) + Number(noted)]

  const inHours = (minute: number | null): minute is number =>
    minute !== null && minute >= start && minute <= end
  const companyNow = nowMinute(day, companyTimezone, now)

  // El día de hoy se abre cerca de la hora actual, con lo recién pasado a la vista.
  const region = useRef<HTMLDivElement>(null)
  const current = Math.max(
    ...agenda.resources.map(({ timezone }) => nowMinute(day, timezone, now) ?? 0),
  )
  const sought = bookings.find(({ id }) => id === highlight)
  const opening = ((sought ? bookingSpan(sought).start : current) - 60 - start) * pixels
  const initial = useRef(opening)
  useLayoutEffect(() => {
    region.current!.scrollTop = initial.current
  }, [])

  function column(resource: AgendaResource) {
    const blocks = blocksOn(agenda.blocks, day).filter(
      ({ resource_id }) => resource_id === null || resource_id === resource.id,
    )
    const current = nowMinute(day, resource.timezone, now)
    const open = openSpans(resource, day)
    return (
      <section
        key={resource.id}
        aria-label={resourceLabel(resource)}
        className="border-line min-w-44 flex-1 border-l"
      >
        <header
          className={`bg-surface border-line sticky top-0 z-20 ${headerHeight} overflow-hidden border-b px-2 py-1 text-sm`}
        >
          <h2 className="truncate font-semibold">{resource.name}</h2>
          {resource.location && <p className="text-muted truncate">{resource.location}</p>}
          <p className="text-muted truncate">{noteOf(resource)}</p>
        </header>
        <div className="bg-bg relative" style={{ height }}>
          {open.map((span) => (
            <div key={span.start} className="bg-surface absolute inset-x-0" style={place(span)} />
          ))}
          {hours.map((hour) => (
            <div
              key={hour}
              className="border-line absolute inset-x-0 border-t"
              style={{ top: (hour - start) * pixels }}
            />
          ))}
          {blocks.map((block) => (
            <p
              key={block.id}
              className="bg-bg border-control text-muted absolute inset-x-0 overflow-hidden border-y border-dashed px-2 text-sm"
              style={place(blockSpan(block))}
            >
              {t.blocked(block.reason)}
            </p>
          ))}
          {/* Detrás de las reservas: marca la hora sin tachar lo que dicen. */}
          {inHours(current) && (
            <div
              aria-hidden="true"
              className="border-danger pointer-events-none absolute inset-x-0 border-t-2"
              style={{ top: (current - start) * pixels }}
            />
          )}
          {bookings
            .filter(({ resource_id }) => resource_id === resource.id)
            .map((booking) => (
              <CompactCard
                key={booking.id}
                booking={booking}
                timezone={resource.timezone}
                highlighted={booking.id === highlight}
                other={calendarId !== '' && booking.calendar_id !== calendarId}
                roomy={place(bookingSpan(booking)).height >= ROOMY * scale}
                className="absolute inset-x-1"
                style={place(bookingSpan(booking))}
                onOpen={() => onOpen(booking)}
              />
            ))}
        </div>
      </section>
    )
  }

  return (
    <div
      ref={region}
      role="region"
      aria-label={t.grid}
      // Se recorre también con el teclado cuando no cabe completa.
      tabIndex={0}
      className="border-line focus-visible:outline-accent isolate max-h-[max(26rem,calc(100dvh-17rem))] overflow-auto rounded-xl border focus-visible:outline-2"
    >
      <div className="flex w-max min-w-full">
        <div aria-hidden="true" className="bg-surface sticky left-0 z-30 w-14 shrink-0">
          <div className={`bg-surface border-line sticky top-0 z-10 border-b ${headerHeight}`} />
          <div className="relative" style={{ height }}>
            {hours.slice(0, -1).map((hour) => (
              <span
                key={hour}
                // La hora actual ocupa su lugar cuando coinciden.
                hidden={
                  inHours(companyNow) && Math.abs(companyNow - hour - LABEL_MIDDLE) < LABEL_MIDDLE
                }
                className="text-muted absolute right-2 text-sm"
                style={{ top: (hour - start) * pixels }}
              >
                {toTime(hour)}
              </span>
            ))}
            {inHours(companyNow) && (
              <span
                className="bg-danger text-surface absolute right-1 -translate-y-1/2 rounded-md px-1.5 text-xs leading-5 font-bold"
                style={{ top: (companyNow - start) * pixels }}
              >
                {formatTime(now, companyTimezone)}
              </span>
            )}
          </div>
        </div>
        {agenda.resources.map(column)}
      </div>
    </div>
  )
}
