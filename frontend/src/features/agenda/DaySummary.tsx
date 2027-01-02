import type { Agenda, AgendaBooking } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Button } from '../../shared/ui/controls'
import { bookingsOn } from './agenda'
import { CompactCard } from './CompactCard'
import { DayBlocks } from './DayBlocks'

const t = texts.agenda

/** Un día dentro de la semana. */
export function DaySummary({
  agenda,
  day,
  calendarId,
  companyTimezone,
  highlight,
  shown,
  onOpen,
  onOpenDay,
}: {
  agenda: Agenda
  day: string
  calendarId: string
  companyTimezone: string
  highlight?: string
  /** Cuántas se muestran; el día completo está a un toque. */
  shown: number
  onOpen: (booking: AgendaBooking) => void
  onOpenDay: () => void
}) {
  const timezones = new Map(agenda.resources.map(({ id, timezone }) => [id, timezone]))
  const bookings = bookingsOn(agenda, day, calendarId)
  return (
    <div className="space-y-2">
      <DayBlocks agenda={agenda} day={day} />
      {bookings.length === 0 && <p className="text-muted px-2 text-sm">{t.empty}</p>}
      <ul className="space-y-1.5">
        {bookings.slice(0, shown).map((booking) => (
          <li key={booking.id}>
            <CompactCard
              booking={booking}
              timezone={timezones.get(booking.resource_id) ?? companyTimezone}
              highlighted={booking.id === highlight}
              roomy
              className="relative w-full py-1.5"
              onOpen={() => onOpen(booking)}
            />
          </li>
        ))}
      </ul>
      {bookings.length > shown && (
        <Button variant="ghost" onClick={onOpenDay}>
          {t.seeAll(bookings.length)}
        </Button>
      )}
    </div>
  )
}
