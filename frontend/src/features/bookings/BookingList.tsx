import { Link, useLocation } from 'react-router'

import type { Booking } from '../../shared/api/client'
import { formatDay, formatTimes } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { Empty } from '../../shared/ui/layout'
import { Pager } from '../../shared/ui/Pager'
import { resourceLabel } from '../catalog/catalog'
import { StatusLabel } from './StatusLabel'
import { PAGE_SIZE } from './bookings'

function Row({
  booking,
  back,
  companyTimezone,
}: {
  booking: Booking
  back: string
  companyTimezone: string
}) {
  return (
    <li className="hover:bg-hover relative -mx-2 flex gap-3.5 rounded-xl px-2 py-3">
      <span
        aria-hidden="true"
        className="w-1.5 shrink-0 rounded-full"
        style={{ background: `var(--cal-${booking.calendar_color})` }}
      />
      <div className="grid min-w-0 flex-1 items-center gap-x-4 gap-y-1 md:grid-cols-[7rem_minmax(0,3fr)_minmax(0,3fr)_minmax(0,2fr)] lg:grid-cols-[7rem_minmax(0,1fr)_minmax(0,1fr)_14.5rem]">
        <p className="text-muted md:text-text font-medium">
          {formatTimes(booking.start_at, booking.end_at, booking.timezone)}
          {booking.timezone !== companyTimezone && (
            <span className="text-muted block text-xs font-normal">
              {texts.slots.timezone(booking.timezone)}
            </span>
          )}
        </p>
        {/* El enlace cubre toda la fila: se abre tocando en cualquier parte. */}
        <Link
          to={`/reservas/${booking.id}`}
          state={{ back }}
          className={`focus-visible:after:outline-accent font-semibold break-words outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 ${booking.status === 'cancelled' ? 'text-muted line-through' : ''}`}
        >
          {booking.subject}
        </Link>
        <p className="text-muted text-sm break-words">
          {booking.calendar_name} ·{' '}
          {resourceLabel({ name: booking.resource_name, location: booking.resource_location })}
        </p>
        <p className="md:justify-self-end">
          <StatusLabel booking={booking} />
        </p>
      </div>
    </li>
  )
}

/** Una página de reservas agrupadas por día, con sus controles para avanzar. */
export function BookingList({
  page: { items, total },
  busy,
  empty,
  offset,
  companyTimezone,
  onOffset,
}: {
  page: { items: Booking[]; total: number }
  /** Muestra lo anterior mientras llega lo nuevo. */
  busy: boolean
  empty: string
  offset: number
  companyTimezone: string
  onOffset: (offset: number) => void
}) {
  const { pathname, search } = useLocation()
  const days = new Map<string, Booking[]>()
  for (const booking of items) {
    const day = booking.start_at.slice(0, 10)
    days.set(day, [...(days.get(day) ?? []), booking])
  }
  return (
    <div
      aria-busy={busy}
      className={`relative space-y-6 transition-opacity ${busy ? 'opacity-60' : ''}`}
    >
      <span className="sr-only" role="status">
        {busy && texts.loading}
      </span>
      {items.length === 0 && <Empty icon="list">{empty}</Empty>}
      {[...days].map(([day, bookings]) => (
        <section key={day}>
          <h2 className="border-line border-b pb-2 text-sm font-bold first-letter:uppercase">
            {formatDay(day)}
          </h2>
          <ul className="mt-1">
            {bookings.map((booking) => (
              <Row
                key={booking.id}
                booking={booking}
                back={pathname + search}
                companyTimezone={companyTimezone}
              />
            ))}
          </ul>
        </section>
      ))}
      <Pager offset={offset} size={PAGE_SIZE} total={total} onOffset={onOffset} />
    </div>
  )
}
