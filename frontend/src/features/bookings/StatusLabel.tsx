import type { Booking, BookingStatus } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'

// El color acompaña al icono; el texto siempre dice el estado (docs/09 §7).
const LOOK: Record<BookingStatus, [icon: string, color: string]> = {
  confirmed: ['●', 'var(--st-confirmed)'],
  completed: ['✓', 'var(--st-completed)'],
  no_show: ['!', 'var(--st-no_show)'],
  cancelled: ['×', 'var(--st-cancelled)'],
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

const PILL = 'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-semibold'

/** Solo el avance, donde ya se sabe que todas están confirmadas. */
export function ProgressLabel({ booking }: { booking: Progress }) {
  const progress = progressOf(booking)
  if (!progress) return null
  return (
    <span key={progress.text} className={`fade-in bg-hover ${PILL}`}>
      <span aria-hidden="true">{progress.icon}</span>
      {progress.text}
    </span>
  )
}

export function StatusLabel({ booking }: { booking: Progress }) {
  const [icon, color] = statusLook(booking)
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={PILL}
        style={{ background: `color-mix(in srgb, ${color} 13%, transparent)` }}
      >
        <span aria-hidden="true" style={{ color }}>
          {icon}
        </span>
        {texts.bookings.statuses[booking.status]}
      </span>
      <ProgressLabel booking={booking} />
    </span>
  )
}
