import { useState } from 'react'

import type { Agenda, Booking, Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Button } from '../../shared/ui/controls'
import { bookingsOn } from './agenda'
import { DayBlocks } from './DayBlocks'
import { EntryCard } from './EntryCard'

const t = texts.agenda

const reveal = (element: HTMLElement | null) => element?.scrollIntoView({ block: 'center' })

/** Muchas a la vez hacen lenta la pantalla; el resto se pide. */
const BATCH = 40

/** Las reservas de un día por hora, para pantallas angostas. */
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
  const bookings = bookingsOn(agenda, day, calendarId)
  const sought = bookings.findIndex(({ id }) => id === highlight)
  const [limit, setLimit] = useState(Math.max(BATCH, sought + 1))
  const rest = bookings.length - limit
  return (
    <div className="space-y-3">
      <DayBlocks agenda={agenda} day={day} />
      {bookings.length === 0 && <p className="text-muted">{t.empty}</p>}
      <ul className="space-y-3">
        {bookings.slice(0, limit).map((booking) => (
          <li
            key={booking.id}
            ref={booking.id === highlight ? reveal : undefined}
            className={`border-line bg-surface shadow-card relative rounded-xl border p-3.5 ${booking.id === highlight ? 'highlight' : ''}`}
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
      {rest > 0 && (
        <Button variant="secondary" onClick={() => setLimit(limit + BATCH)}>
          {t.more(Math.min(rest, BATCH))}
        </Button>
      )}
    </div>
  )
}
