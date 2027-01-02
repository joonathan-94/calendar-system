import type { Booking, BookingStep } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Actions, Button, RequestError } from '../../shared/ui/controls'
import { Page } from '../../shared/ui/layout'
import type { useBookingAction } from './bookings'

const t = texts.attention
type Action = ReturnType<typeof useBookingAction>

/** Terminan la reserva y no se deshacen: piden confirmación. */
export type FinalStep = 'complete' | 'no-show'
const isFinal = (step: BookingStep): step is FinalStep => step === 'complete' || step === 'no-show'

/** El siguiente paso como botón principal y los demás al lado (docs/09 §3). */
export function Attention({
  steps,
  about,
  action,
  onConfirm,
  onStart,
  onDone,
}: {
  steps: BookingStep[]
  /** De quién se trata, cuando hay varias reservas a la vista. */
  about?: string
  action: Action
  onConfirm: (step: FinalStep) => void
  onStart?: () => void
  onDone: (message: string, step: BookingStep, saved: Booking) => void
}) {
  if (steps.length === 0) return null
  // El servidor los envía en orden; deshacer o una inasistencia nunca son el paso natural.
  const main = steps.find((step) => step !== 'undo-step' && step !== 'no-show')

  function press(step: BookingStep) {
    if (action.isPending) return
    if (isFinal(step)) return onConfirm(step)
    onStart?.()
    action.mutate(
      { kind: 'step', step },
      { onSuccess: (saved) => onDone(t.done[step], step, saved) },
    )
  }
  const button = (step: BookingStep, position: 'main' | 'other') => (
    <Button
      // El principal es siempre el mismo botón: al avanzar conserva el foco del teclado.
      key={position === 'main' ? 'main' : step}
      variant={position === 'main' ? 'primary' : 'secondary'}
      aria-label={about && `${t.steps[step]}: ${about}`}
      aria-disabled={action.isPending}
      onClick={(event) => {
        // El segundo clic de un doble clic no debe registrar también el paso siguiente.
        if (event.detail <= 1) press(step)
      }}
    >
      <span key={step} className="fade-in">
        {t.steps[step]}
      </span>
    </Button>
  )
  return (
    <div role="group" aria-label={t.title} className="flex flex-wrap gap-3">
      {main && button(main, 'main')}
      {steps.filter((step) => step !== main).map((step) => button(step, 'other'))}
    </div>
  )
}

export function ConfirmStep({
  step,
  booking,
  when,
  action,
  onDone,
  onClose,
}: {
  step: FinalStep
  booking: Booking
  when: string
  action: Action
  onDone: (message: string) => void
  onClose: () => void
}) {
  return (
    <Page title={t.steps[step]} focusTitle>
      <div className="space-y-4">
        <p className="font-semibold break-words">
          {booking.subject}: {when}
        </p>
        <p>{t.confirm[step]}</p>
        <RequestError error={action.error} />
        <Actions>
          <Button
            variant={step === 'no-show' ? 'danger' : 'primary'}
            aria-disabled={action.isPending}
            onClick={() => {
              if (action.isPending) return
              action.mutate({ kind: 'step', step }, { onSuccess: () => onDone(t.done[step]) })
            }}
          >
            {action.isPending ? texts.common.saving : t.confirmSubmit[step]}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {texts.common.back}
          </Button>
        </Actions>
      </div>
    </Page>
  )
}
