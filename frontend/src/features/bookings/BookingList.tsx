import { Link } from 'react-router'

import type { Booking } from '../../shared/api/client'
import { formatDay, formatTimes } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { Button } from '../../shared/ui/controls'
import { ItemList } from '../catalog/ItemList'
import { resourceLabel } from '../catalog/catalog'
import { StatusLabel } from './StatusLabel'
import { PAGE_SIZE } from './bookings'

/** Una página de reservas, con sus controles para avanzar. */
export function BookingList({
  page: { items, total },
  empty,
  offset,
  onOffset,
}: {
  page: { items: Booking[]; total: number }
  empty: string
  offset: number
  onOffset: (offset: number) => void
}) {
  return (
    <>
      <ItemList
        items={items}
        empty={empty}
        render={(booking) => (
          <div className="flex min-w-0 gap-3">
            <span
              aria-hidden="true"
              className="w-1.5 shrink-0 rounded-full"
              style={{ background: `var(--cal-${booking.calendar_color})` }}
            />
            <div className="min-w-0">
              <p className="text-muted text-sm">
                {formatDay(booking.start_at.slice(0, 10))},{' '}
                {formatTimes(booking.start_at, booking.end_at, booking.timezone)}
              </p>
              <Link
                to={`/reservas/${booking.id}`}
                className={`text-accent focus-visible:outline-accent inline-flex min-h-11 max-w-full items-center font-medium break-words focus-visible:outline-2 ${booking.status === 'cancelled' ? 'line-through' : 'underline'}`}
              >
                {booking.subject}
              </Link>
              <p className="text-sm break-words">
                <StatusLabel booking={booking} /> · {booking.calendar_name} ·{' '}
                {resourceLabel({
                  name: booking.resource_name,
                  location: booking.resource_location,
                })}
              </p>
            </div>
          </div>
        )}
      />
      {(total > PAGE_SIZE || offset > 0) && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            disabled={offset === 0}
            onClick={() => onOffset(offset - PAGE_SIZE)}
          >
            {texts.users.previous}
          </Button>
          <span>{texts.users.range(offset + 1, Math.min(offset + PAGE_SIZE, total), total)}</span>
          <Button
            variant="secondary"
            disabled={offset + PAGE_SIZE >= total}
            onClick={() => onOffset(offset + PAGE_SIZE)}
          >
            {texts.users.next}
          </Button>
        </div>
      )}
    </>
  )
}
