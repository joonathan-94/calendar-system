import type { Booking, BookingEvent, Me } from '../../shared/api/client'
import { formatDay, formatInstant, formatTimes, today } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { QueryStatus } from '../../shared/ui/controls'
import { Section } from '../../shared/ui/layout'
import { resourceLabel, useResources } from '../catalog/catalog'
import { useBookingEvents } from './bookings'

const t = texts.bookings

export function History({ me, booking }: { me: Me; booking: Booking }) {
  const events = useBookingEvents(booking.id, true)
  const resources = useResources()

  function details({ previous_values: previous, reason, outside_window }: BookingEvent): string[] {
    const { start_at, end_at, resource_id, subject, arrived_at, service_started_at } =
      previous as Record<string, string>
    const resource = resources.data?.find(({ id }) => id === resource_id)
    const before =
      start_at && end_at
        ? [
            `${formatDay(today(booking.timezone, new Date(start_at)))}, ${formatTimes(start_at, end_at, booking.timezone)}`,
            resource && resourceLabel(resource),
          ]
            .filter(Boolean)
            .join(' · ')
        : ''
    return [
      before && t.before(before),
      subject && t.before(subject),
      'extra_data' in previous && t.formChanged,
      service_started_at && texts.attention.startRemoved,
      arrived_at && texts.attention.arrivalRemoved,
      reason && t.withReason(reason),
      outside_window && t.exception,
    ].filter((line): line is string => Boolean(line))
  }

  return (
    <Section title={t.history}>
      <QueryStatus query={events} />
      <ol className="border-line ml-1.5 space-y-5 border-l-2 empty:hidden">
        {events.data?.map((event, index) => (
          <li key={index} className="relative pl-5">
            <span
              aria-hidden="true"
              className="bg-accent ring-surface absolute top-1.5 -left-[7px] size-3 rounded-full ring-4"
            />
            <p className="font-semibold">{t.events[event.event_type]}</p>
            <p className="text-muted text-sm">
              {formatInstant(event.occurred_at, me.company.timezone)} · {event.actor_name}
            </p>
            {details(event).map((line) => (
              <p key={line} className="text-sm break-words">
                {line}
              </p>
            ))}
          </li>
        ))}
      </ol>
    </Section>
  )
}
