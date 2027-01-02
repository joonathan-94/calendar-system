import { useLayoutEffect, useRef } from 'react'

import type { Agenda, AgendaBooking, AgendaResource } from '../../shared/api/client'
import { formatTimes } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { progressOf, statusLook } from '../bookings/StatusLabel'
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

const t = texts.agenda

function GridCard({
  booking,
  timezone,
  other,
  highlighted,
  style,
  onOpen,
}: {
  booking: AgendaBooking
  timezone: string
  other: boolean
  highlighted: boolean
  style: { top: number; height: number }
  onOpen: () => void
}) {
  const [icon, color] = statusLook(booking)
  const progress = progressOf(booking)
  const roomy = style.height >= 64
  return (
    <button
      type="button"
      onClick={onOpen}
      style={{ ...style, borderLeftColor: `var(--cal-${booking.calendar_color})` }}
      className={`border-control bg-surface focus-visible:outline-accent absolute inset-x-1 flex flex-col overflow-hidden rounded-md border border-l-[6px] px-2 py-0.5 text-left text-sm focus-visible:z-10 focus-visible:outline-2 ${other ? 'border-dashed' : ''} ${highlighted ? 'highlight' : ''}`}
    >
      <span className="flex max-w-full items-center gap-1.5 whitespace-nowrap">
        <span aria-hidden="true" className="font-bold" style={{ color }}>
          {icon}
        </span>
        {formatTimes(booking.start_at, booking.end_at, timezone)}
        {progress && (
          <span aria-hidden="true" className="font-bold">
            {progress.icon}
          </span>
        )}
        {booking.affected && (
          <span aria-hidden="true" className="font-bold" style={{ color: 'var(--cal-amber)' }}>
            !
          </span>
        )}
      </span>
      <span className="sr-only">, </span>
      <span className="max-w-full truncate font-medium">{booking.subject}</span>
      <span className="sr-only">, </span>
      <span className={roomy ? 'text-muted max-w-full truncate' : 'sr-only'}>
        {progress && <span className="text-text font-medium">{progress.text} · </span>}
        {booking.calendar_name}
      </span>
      {/* Lo que a la vista indican los iconos. */}
      <span className="sr-only">
        , {texts.bookings.statuses[booking.status]}
        {booking.affected && `, ${t.affected}`}
      </span>
    </button>
  )
}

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
  const { start, end, pixels } = dayScale(
    agenda.resources.flatMap((resource) => openSpans(resource, day)),
    bookings.map(bookingSpan),
  )
  const hours = Array.from({ length: (end - start) / 60 + 1 }, (_, index) => start + index * 60)
  const height = (end - start) * pixels
  const place = (span: Span) => {
    const top = Math.max(span.start, start)
    return {
      top: (top - start) * pixels,
      height: Math.max(0, Math.min(span.end, end) - top) * pixels,
    }
  }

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
        <header className="bg-surface border-line sticky top-0 z-20 h-18 overflow-hidden border-b px-2 py-1 text-sm">
          <h2 className="truncate font-semibold">{resource.name}</h2>
          <p className="text-muted truncate">{resource.location}</p>
          <p className="text-muted truncate">
            {[
              resource.timezone !== companyTimezone && texts.slots.timezone(resource.timezone),
              open.length === 0 && t.closed,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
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
          {bookings
            .filter(({ resource_id }) => resource_id === resource.id)
            .map((booking) => (
              <GridCard
                key={booking.id}
                booking={booking}
                timezone={resource.timezone}
                highlighted={booking.id === highlight}
                other={calendarId !== '' && booking.calendar_id !== calendarId}
                style={place(bookingSpan(booking))}
                onOpen={() => onOpen(booking)}
              />
            ))}
          {current !== null && current >= start && current <= end && (
            <div
              aria-hidden="true"
              className="border-danger pointer-events-none absolute inset-x-0 z-10 border-t-2"
              style={{ top: (current - start) * pixels }}
            />
          )}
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
      className="border-line focus-visible:outline-accent isolate max-h-[75dvh] overflow-auto rounded-lg border focus-visible:outline-2"
    >
      <div className="flex w-max min-w-full">
        <div aria-hidden="true" className="bg-surface sticky left-0 z-30 w-14 shrink-0">
          <div className="bg-surface border-line sticky top-0 z-10 h-18 border-b" />
          <div className="relative" style={{ height }}>
            {hours.slice(0, -1).map((hour) => (
              <span
                key={hour}
                className="text-muted absolute right-2 text-sm"
                style={{ top: (hour - start) * pixels }}
              >
                {toTime(hour)}
              </span>
            ))}
          </div>
        </div>
        {agenda.resources.map(column)}
      </div>
    </div>
  )
}
