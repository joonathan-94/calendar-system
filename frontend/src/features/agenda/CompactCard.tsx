import type { AgendaBooking } from '../../shared/api/client'
import { formatTimes } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { progressOf, statusLook } from '../bookings/StatusLabel'

const t = texts.agenda

/** Una reserva en poco espacio; al tocarla se abre completa. */
export function CompactCard({
  booking,
  timezone,
  other = false,
  highlighted,
  roomy,
  className = '',
  style,
  onOpen,
}: {
  booking: AgendaBooking
  timezone: string
  /** De un calendario que no es el elegido. */
  other?: boolean
  highlighted: boolean
  /** Cabe una tercera línea. */
  roomy: boolean
  className?: string
  style?: { top: number; height: number }
  onOpen: () => void
}) {
  const [icon, color] = statusLook(booking)
  const progress = progressOf(booking)
  const tone = `var(--cal-${booking.calendar_color})`
  return (
    <button
      type="button"
      onClick={onOpen}
      style={{
        ...style,
        borderColor: `color-mix(in srgb, ${tone} 45%, var(--surface))`,
        borderLeftColor: tone,
        background: `color-mix(in srgb, ${tone} ${booking.status === 'confirmed' ? 11 : 4}%, var(--surface))`,
      }}
      className={`focus-visible:outline-accent hover:shadow-pop flex flex-col overflow-hidden rounded-lg border border-l-[5px] px-2 py-0.5 text-left text-sm transition-shadow focus-visible:z-10 focus-visible:outline-2 ${other ? 'border-dashed' : ''} ${highlighted ? 'highlight' : ''} ${className}`}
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
          <span aria-hidden="true" className="text-warn font-bold">
            !
          </span>
        )}
      </span>
      <span className="sr-only">, </span>
      <span className="max-w-full truncate font-semibold">{booking.subject}</span>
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
