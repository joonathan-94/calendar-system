import type { Booking, BookingStatus } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'

// El color acompaña al icono; el texto siempre dice el estado (docs/09 §7).
const LOOK: Record<BookingStatus, [icon: string, color: string]> = {
  confirmed: ['●', 'var(--cal-blue)'],
  completed: ['✓', 'var(--cal-green)'],
  no_show: ['!', 'var(--cal-amber)'],
  cancelled: ['×', 'var(--cal-gray)'],
}

/** Estado y, mientras siga confirmada, su avance del día. */
export function StatusLabel({
  booking: { status, arrived_at, service_started_at },
}: {
  booking: Pick<Booking, 'status' | 'arrived_at' | 'service_started_at'>
}) {
  const [icon, color] = LOOK[status]
  const progress =
    status === 'confirmed' &&
    (service_started_at ? texts.attention.inService : arrived_at && texts.attention.arrived)
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className="font-bold" style={{ color }}>
        {icon}
      </span>
      {texts.bookings.statuses[status]}
      {progress && (
        <span className="font-medium">
          <span aria-hidden="true">{service_started_at ? '▶' : '→'} </span>
          {progress}
        </span>
      )}
    </span>
  )
}
