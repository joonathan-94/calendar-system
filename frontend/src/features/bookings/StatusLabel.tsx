import type { BookingStatus } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'

// El color acompaña al icono; el texto siempre dice el estado (docs/09 §7).
const LOOK: Record<BookingStatus, [icon: string, color: string]> = {
  confirmed: ['●', 'var(--cal-blue)'],
  completed: ['✓', 'var(--cal-green)'],
  no_show: ['!', 'var(--cal-amber)'],
  cancelled: ['×', 'var(--cal-gray)'],
}

export function StatusLabel({ status }: { status: BookingStatus }) {
  const [icon, color] = LOOK[status]
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className="font-bold" style={{ color }}>
        {icon}
      </span>
      {texts.bookings.statuses[status]}
    </span>
  )
}
