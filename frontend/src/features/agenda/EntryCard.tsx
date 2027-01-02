import { useState } from 'react'
import { Link } from 'react-router'

import type { AgendaBooking, AgendaResource, Booking, Me } from '../../shared/api/client'
import { formatTimes } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { Button, RequestError } from '../../shared/ui/controls'
import { Attention, type FinalStep } from '../bookings/Attention'
import { formatAnswer, useBookingAction } from '../bookings/bookings'
import { StatusLabel } from '../bookings/StatusLabel'
import { resourceLabel } from '../catalog/catalog'

const t = texts.agenda

/** Una reserva con su siguiente paso. Lo demás se hace desde su detalle. */
export function EntryCard({
  me,
  booking,
  resource,
  onDone,
}: {
  me: Me
  booking: AgendaBooking
  resource?: AgendaResource
  onDone: (saved: Booking, message: string) => void
}) {
  const action = useBookingAction(me, booking)
  const [confirming, setConfirming] = useState<FinalStep | null>(null)
  // El paso natural; deshacer e inasistencia están en el detalle (docs/09 §3).
  const next = booking.steps.filter((step) => step !== 'undo-step' && step !== 'no-show')
  const step = confirming && booking.steps.includes(confirming) ? confirming : null

  return (
    <div className="flex min-w-0 gap-3">
      <span
        aria-hidden="true"
        className="w-1.5 shrink-0 rounded-full"
        style={{ background: `var(--cal-${booking.calendar_color})` }}
      />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-muted text-sm">
          {formatTimes(booking.start_at, booking.end_at, resource?.timezone ?? me.company.timezone)}
        </p>
        <Link
          to={`/reservas/${booking.id}`}
          className="text-accent focus-visible:outline-accent inline-flex min-h-11 max-w-full items-center font-medium break-words underline focus-visible:outline-2"
        >
          <span className="min-w-0 break-words">{booking.subject}</span>
        </Link>
        <p className="text-sm break-words">
          <StatusLabel booking={booking} />
        </p>
        <p className="text-muted text-sm break-words">
          {[booking.calendar_name, resource && resourceLabel(resource)].filter(Boolean).join(' · ')}
        </p>
        {booking.summary.map(({ label, type, value }) => (
          <p key={label} className="text-sm break-words">
            <span className="text-muted">{label}:</span> {formatAnswer(type, value)}
          </p>
        ))}
        {booking.affected && (
          <p className="text-sm font-medium">
            <span aria-hidden="true" style={{ color: 'var(--cal-amber)' }}>
              !{' '}
            </span>
            {t.affected}
          </p>
        )}
        <RequestError error={action.error} />
        {step ? (
          <div className="space-y-2">
            <p role="status" className="text-sm">
              {texts.attention.confirm[step]}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                autoFocus
                aria-disabled={action.isPending}
                onClick={() => {
                  if (action.isPending) return
                  action.mutate(
                    { kind: 'step', step },
                    { onSuccess: (saved) => onDone(saved, texts.attention.done[step]) },
                  )
                }}
              >
                {texts.attention.confirmSubmit[step]}
              </Button>
              <Button variant="secondary" onClick={() => setConfirming(null)}>
                {texts.common.back}
              </Button>
            </div>
          </div>
        ) : (
          <Attention
            steps={next.slice(0, 1)}
            about={booking.subject}
            action={action}
            onConfirm={setConfirming}
            onDone={(message, _, saved) => onDone(saved, message)}
          />
        )}
      </div>
    </div>
  )
}
