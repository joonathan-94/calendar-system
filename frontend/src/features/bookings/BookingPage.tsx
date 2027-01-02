import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'

import type { Booking, CalendarField, Me, Slot } from '../../shared/api/client'
import { formatDay, formatInstant, formatTimes } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { Button, Card, Field, QueryStatus, RequestError } from '../../shared/ui/controls'
import { resourceLabel, useCalendars, useFields, useResources } from '../catalog/catalog'
import { SlotFinder, startSearch } from '../slots/SlotFinder'
import { Attention, ConfirmStep, type FinalStep } from './Attention'
import { BookingFields } from './BookingFields'
import { History } from './History'
import { Share } from './Share'
import { StatusLabel } from './StatusLabel'
import {
  formatAnswer,
  isOutdated,
  needsOtherSlot,
  toExtraData,
  toFormValues,
  useBooking,
  useBookingAction,
} from './bookings'

const t = texts.bookings
type Mode = 'view' | 'move' | 'edit' | 'cancel' | FinalStep
type Action = ReturnType<typeof useBookingAction>

const when = ({ start_at, end_at, timezone }: Pick<Slot, 'start_at' | 'end_at' | 'timezone'>) =>
  `${formatDay(start_at.slice(0, 10))}, ${formatTimes(start_at, end_at, timezone)}`
const place = ({ resource_name, resource_location }: Booking) =>
  resourceLabel({ name: resource_name, location: resource_location })

/** Solo empresa, asunto, recurso y horario: nunca los datos del formulario (docs/04 §6). */
function confirmation(me: Me, booking: Booking): string {
  const zone =
    booking.timezone === me.company.timezone ? '' : ` (${texts.slots.timezone(booking.timezone)})`
  return [
    texts.share.heading(me.company.name),
    booking.subject,
    when(booking) + zone,
    place(booking),
  ].join('\n')
}

function answer({ type, options }: CalendarField, value: unknown): string {
  const option = options?.find((item) => item.value === value)
  return option?.label ?? formatAnswer(type, value)
}

function Actions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-3">{children}</div>
}

function Move({
  me,
  booking,
  action,
  onDone,
  onClose,
}: {
  me: Me
  booking: Booking
  action: Action
  onDone: () => void
  onClose: () => void
}) {
  const calendars = useCalendars()
  const resources = useResources()
  const [slot, setSlot] = useState<Slot | null>(null)
  const [search, setSearch] = useState(() => ({
    ...startSearch(me, booking.calendar_id),
    blocks: booking.blocks,
    bookingId: booking.id,
  }))
  const calendar = calendars.data?.find(({ id }) => id === booking.calendar_id)

  if (slot) {
    const resource = resources.data?.find(({ id }) => id === slot.resource_id)
    return (
      <Card key="confirm" title={t.moveConfirm} focusTitle>
        <div className="space-y-4">
          <dl className="space-y-3">
            <div>
              <dt className="text-muted text-sm">{t.was}</dt>
              <dd className="break-words">
                {when(booking)} · {place(booking)}
              </dd>
            </div>
            <div>
              <dt className="text-muted text-sm">{t.willBe}</dt>
              <dd className="font-medium break-words">
                {[when(slot), resource && resourceLabel(resource)].filter(Boolean).join(' · ')}
              </dd>
            </div>
          </dl>
          <RequestError error={action.error} />
          <Actions>
            <Button
              aria-disabled={action.isPending}
              onClick={() => {
                if (action.isPending) return
                action.mutate(
                  {
                    kind: 'change',
                    changes: {
                      start_at: slot.start_at,
                      resource_id: slot.resource_id,
                      blocks: search.blocks,
                    },
                  },
                  {
                    onSuccess: onDone,
                    onError: (error) => needsOtherSlot(error) && setSlot(null),
                  },
                )
              }}
            >
              {action.isPending ? texts.common.saving : t.moveSubmit}
            </Button>
            <Button variant="secondary" onClick={() => setSlot(null)}>
              {t.otherSlot}
            </Button>
          </Actions>
        </div>
      </Card>
    )
  }
  return (
    <Card key="slot" title={t.move} focusTitle>
      <div className="space-y-4">
        <p>
          {t.was}: {when(booking)}
        </p>
        <RequestError error={action.error} />
        <QueryStatus query={calendars} />
        {calendars.data && <QueryStatus query={resources} />}
        {calendar && resources.data && (
          <SlotFinder
            me={me}
            calendars={[calendar]}
            resources={resources.data}
            search={search}
            onSearch={(next) => setSearch({ ...search, ...next })}
            onPick={(next) => {
              action.reset()
              setSlot(next)
            }}
          />
        )}
        <Button variant="secondary" onClick={onClose}>
          {texts.common.back}
        </Button>
      </div>
    </Card>
  )
}

function Edit({
  booking,
  fields,
  action,
  onDone,
  onClose,
}: {
  booking: Booking
  fields: CalendarField[]
  action: Action
  onDone: () => void
  onClose: () => void
}) {
  const [values, setValues] = useState(() => toFormValues(booking))
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (action.isPending) return
    const changes = { subject: values.subject, extra_data: toExtraData(fields, values) }
    action.mutate({ kind: 'change', changes }, { onSuccess: onDone })
  }
  return (
    <Card title={t.edit} focusTitle>
      <form onSubmit={submit} className="max-w-sm space-y-4">
        <BookingFields
          subjectLabel={booking.subject_label}
          fields={fields}
          values={values}
          onChange={setValues}
        />
        <RequestError error={action.error} />
        <Actions>
          <Button type="submit" aria-disabled={action.isPending}>
            {action.isPending ? texts.common.saving : texts.common.save}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {texts.common.back}
          </Button>
        </Actions>
      </form>
    </Card>
  )
}

function Cancel({
  booking,
  exception,
  action,
  onDone,
  onClose,
}: {
  booking: Booking
  exception: boolean
  action: Action
  onDone: () => void
  onClose: () => void
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (action.isPending) return
    const reason = String(new FormData(event.currentTarget).get('reason')).trim() || null
    action.mutate({ kind: 'cancel', reason }, { onSuccess: onDone })
  }
  return (
    <Card title={t.cancel} focusTitle>
      <form onSubmit={submit} className="max-w-sm space-y-4">
        <p className="break-words">
          {booking.subject}: {when(booking)}
        </p>
        <p>{t.cancelHint}</p>
        {exception && <p>{t.exceptionHint}</p>}
        <Field
          id="reason"
          name="reason"
          label={t.optional(texts.blocks.reason)}
          required={false}
          maxLength={160}
          autoComplete="off"
        />
        <RequestError error={action.error} />
        <Actions>
          <Button type="submit" aria-disabled={action.isPending}>
            {action.isPending ? texts.common.saving : t.cancelSubmit}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {texts.common.back}
          </Button>
        </Actions>
      </form>
    </Card>
  )
}

function Details({
  me,
  booking,
  seenAt,
  mode,
  setMode,
}: {
  me: Me
  booking: Booking
  seenAt: number
  mode: Mode
  setMode: (mode: Mode) => void
}) {
  const navigate = useNavigate()
  const { state } = useLocation() as { state: { created?: boolean } | null }
  const action = useBookingAction(me, booking)
  const fields = useFields(booking.calendar_id)
  const notice = useRef<HTMLParagraphElement>(null)
  const [done, setDone] = useState(state?.created ? t.created : '')

  const confirmed = booking.status === 'confirmed'
  const closed = seenAt > Date.parse(booking.change_closes_at)
  const canOverride = me.permissions.includes('bookings.override_window')
  const open = (next: Mode) => {
    action.reset()
    setDone('')
    setMode(next)
  }
  const finish = (message: string) => {
    setMode('view')
    setDone(message)
  }
  const forms = {
    action,
    booking,
    onClose: () => open('view'),
    onDone: () => finish(texts.common.saved),
  }

  // Si la reserva cambió entretanto, se muestra como está ahora junto con el aviso.
  if (!isOutdated(action.error) && confirmed) {
    if (mode === 'move') return <Move me={me} {...forms} />
    if (mode === 'edit' && fields.data) return <Edit {...forms} fields={fields.data} />
    if (mode === 'cancel') return <Cancel {...forms} exception={closed} />
    if (mode === 'complete' || mode === 'no-show') {
      return <ConfirmStep {...forms} onDone={finish} step={mode} when={when(booking)} />
    }
  }

  const started = booking.service_started_at !== null
  const canMove = confirmed && !started && (!closed || canOverride)
  const stamp = (label: string, instant: string | null): [string, string][] =>
    instant ? [[label, formatInstant(instant, booking.timezone)]] : []
  const facts: [string, ReactNode][] = [
    [t.status, <StatusLabel key="status" booking={booking} />],
    ...stamp(texts.attention.arrivedAt, booking.arrived_at),
    ...stamp(texts.attention.startedAt, booking.service_started_at),
    [texts.slots.calendar, booking.calendar_name],
    [texts.slots.resource, place(booking)],
    ...(fields.data ?? [])
      .filter(({ key }) => key in booking.extra_data)
      .map((field): [string, string] => [
        field.label,
        answer(field, booking.extra_data[field.key]),
      ]),
    [t.requestedBy, booking.requested_by],
  ]
  return (
    <div className="space-y-4">
      <Card title={booking.subject} pageTitle={t.one} focusTitle>
        <div className="space-y-4">
          <p role="status" ref={notice} tabIndex={-1} className="text-ok outline-none">
            {done}
          </p>
          <RequestError error={action.error} />
          <div>
            <p className="text-lg font-medium">{when(booking)}</p>
            {booking.timezone !== me.company.timezone && (
              <p className="text-muted text-sm">{texts.slots.timezone(booking.timezone)}</p>
            )}
          </div>
          <Attention
            steps={booking.steps}
            action={action}
            onConfirm={open}
            // Tras un conflicto pudo quedar abierta una edición que ya no se muestra.
            onStart={() => open('view')}
            onDone={(message, step) => {
              setDone(message)
              // Al deshacer puede desaparecer el botón que tenía el foco.
              if (step === 'undo-step') notice.current?.focus()
            }}
          />
          <dl className="space-y-3">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted text-sm">{label}</dt>
                <dd className="break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <QueryStatus query={fields} />
          {confirmed && (
            <p className="text-muted text-sm">
              {started
                ? texts.attention.locked
                : !closed
                  ? t.until(formatInstant(booking.change_closes_at, booking.timezone))
                  : canOverride
                    ? t.exceptionHint
                    : t.closed}
            </p>
          )}
          <Actions>
            {canMove && (
              <Button
                variant={booking.steps.length > 0 ? 'secondary' : 'primary'}
                onClick={() => open('move')}
              >
                {t.move}
              </Button>
            )}
            {confirmed && (
              <Button variant="secondary" onClick={() => open('edit')}>
                {t.edit}
              </Button>
            )}
            {canMove && (
              <Button variant="secondary" onClick={() => open('cancel')}>
                {t.cancel}
              </Button>
            )}
            <Button variant="secondary" onClick={() => void navigate('/reservas')}>
              {t.toList}
            </Button>
            {me.permissions.includes('bookings.read_all') && (
              <Button
                variant="secondary"
                onClick={() =>
                  void navigate(`/agenda?dia=${booking.start_at.slice(0, 10)}`, {
                    state: { highlight: booking.id },
                  })
                }
              >
                {t.toAgenda}
              </Button>
            )}
          </Actions>
        </div>
      </Card>
      {confirmed && <Share bookingId={booking.id} text={confirmation(me, booking)} />}
      {me.permissions.includes('bookings.history') && <History me={me} booking={booking} />}
    </div>
  )
}

function LoadedBooking({ me, id }: { me: Me; id: string }) {
  const [mode, setMode] = useState<Mode>('view')
  const booking = useBooking(id, mode === 'view')
  if (booking.data) {
    return (
      <Details
        me={me}
        booking={booking.data}
        seenAt={booking.dataUpdatedAt}
        mode={mode}
        setMode={setMode}
      />
    )
  }
  return (
    <Card title={t.one}>
      <QueryStatus query={booking} />
    </Card>
  )
}

export function BookingPage({ me }: { me: Me }) {
  const { id = '' } = useParams()
  return <LoadedBooking key={id} me={me} id={id} />
}
