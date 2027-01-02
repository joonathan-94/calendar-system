import type { Booking, BookingStatus } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'

// El color acompaña al icono; el texto siempre dice el estado (docs/09 §7).
const LOOK: Record<BookingStatus, [icon: string, color: string]> = {
  confirmed: ['●', 'var(--cal-blue)'],
  completed: ['✓', 'var(--cal-green)'],
  no_show: ['!', 'var(--cal-amber)'],
  cancelled: ['×', 'var(--cal-gray)'],
}

type Progress = Pick<Booking, 'status' | 'arrived_at' | 'service_started_at'>

export const statusLook = ({ status }: Progress) => LOOK[status]

// El selector U+FE0E evita que se dibuje como emoji.
export const PROGRESS = {
  arrived: { icon: '→', text: texts.attention.arrived },
  in_service: { icon: '▶\uFE0E', text: texts.attention.inService },
}

/** El avance del día, mientras siga confirmada. */
export function progressOf({ status, arrived_at, service_started_at }: Progress) {
  if (status !== 'confirmed') return null
  if (service_started_at) return PROGRESS.in_service
  return arrived_at ? PROGRESS.arrived : null
}

export function StatusLabel({ booking }: { booking: Progress }) {
  const [icon, color] = statusLook(booking)
  const progress = progressOf(booking)
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5">
      <span aria-hidden="true" className="font-bold" style={{ color }}>
        {icon}
      </span>
      {texts.bookings.statuses[booking.status]}
      {progress && (
        <span key={progress.text} className="fade-in font-medium">
          <span aria-hidden="true">{progress.icon} </span>
          {progress.text}
        </span>
      )}
    </span>
  )
}
