import type { Agenda, Booking, Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { resourceLabel } from '../catalog/catalog'
import { toTime } from '../catalog/schedule'
import { blocksOn, localDay } from './agenda'
import { EntryCard } from './EntryCard'

const t = texts.agenda

const reveal = (element: HTMLElement | null) => element?.scrollIntoView({ block: 'center' })

/** Las reservas de un día por hora: sirve en teléfonos y en cada día de la semana. */
export function DayList({
  me,
  agenda,
  day,
  calendarId,
  highlight,
  onDone,
}: {
  me: Me
  agenda: Agenda
  day: string
  calendarId: string
  /** La reserva de la que se viene, para encontrarla de un vistazo. */
  highlight?: string
  onDone: (saved: Booking, message: string) => void
}) {
  const resources = new Map(agenda.resources.map((resource) => [resource.id, resource]))
  const bookings = agenda.bookings.filter(
    ({ start_at, calendar_id }) =>
      localDay(start_at) === day && (calendarId === '' || calendar_id === calendarId),
  )
  return (
    <div className="space-y-3">
      {blocksOn(agenda.blocks, day).map((block) => {
        const resource = block.resource_id === null ? null : resources.get(block.resource_id)
        const hours =
          block.start_minute !== null && block.end_minute !== null
            ? `${toTime(block.start_minute)} – ${toTime(block.end_minute)}`
            : texts.blocks.allDay
        return (
          <p
            key={block.id}
            className="border-control text-muted rounded-md border border-dashed px-2 py-1 text-sm break-words"
          >
            {t.blocked(block.reason)}
            <br />
            {[hours, resource ? resourceLabel(resource) : texts.blocks.company].join(' · ')}
          </p>
        )
      })}
      {bookings.length === 0 && <p className="text-muted">{t.empty}</p>}
      <ul className="space-y-3">
        {bookings.map((booking) => (
          <li
            key={booking.id}
            ref={booking.id === highlight ? reveal : undefined}
            className={`border-line bg-surface relative rounded-lg border p-3 ${booking.id === highlight ? 'highlight' : ''}`}
          >
            <EntryCard
              me={me}
              booking={booking}
              resource={resources.get(booking.resource_id)}
              onDone={onDone}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}
