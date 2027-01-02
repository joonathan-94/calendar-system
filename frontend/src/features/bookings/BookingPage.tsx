import { useRef, useState, type FormEvent } from 'react'
import { useLocation, useParams } from 'react-router'

import type { Booking, CalendarField, Me, Slot } from '../../shared/api/client'
import { formatDay, formatInstant, formatTimes } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import {
  Actions,
  Button,
  ButtonLink,
  Field,
  QueryStatus,
  RequestError,
} from '../../shared/ui/controls'
import { Page, Panel } from '../../shared/ui/layout'
import { useView } from '../../shared/ui/view'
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
type Mode = 'move' | 'edit' | 'cancel' | FinalStep
/** Cómo se llama cada paso en la dirección. */
const VIEWS: Record<Mode, string> = {
  move: 'cambiar-horario',
  edit: 'editar',
  cancel: 'cancelar',
  complete: 'terminar',
  'no-show': 'no-asistio',
}
const MODES = Object.keys(VIEWS) as Mode[]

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
      <Page key="confirm" title={t.moveConfirm} focusTitle>
        <div className="space-y-5">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="bg-bg rounded-xl p-4">
              <dt className="text-muted text-sm">{t.was}</dt>
              <dd className="break-words">
                {when(booking)} · {place(booking)}
              </dd>
            </div>
            <div className="bg-accent-soft rounded-xl p-4">
              <dt className="text-muted text-sm">{t.willBe}</dt>
              <dd className="font-semibold break-words">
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
      </Page>
    )
  }
  return (
    <Page key="slot" title={t.move} width="list" focusTitle>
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
    </Page>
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
    <Page title={t.edit} focusTitle>
      <form onSubmit={submit} className="max-w-md space-y-5">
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
    </Page>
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
    <Page title={t.cancel} focusTitle>
      <form onSubmit={submit} className="max-w-md space-y-5">
        <p className="font-semibold break-words">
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
          <Button variant="danger" type="submit" aria-disabled={action.isPending}>
            {action.isPending ? texts.common.saving : t.cancelSubmit}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {texts.common.back}
          </Button>
        </Actions>
      </form>
    </Page>
  )
}

function Details({
  me,
  booking,
  seenAt,
  mode,
  view,
}: {
  me: Me
  booking: Booking
  seenAt: number
  mode?: Mode
  view: ReturnType<typeof useView>
}) {
  const { state } = useLocation() as { state: { created?: boolean; back?: string } | null }
  // Si cambió entretanto, se cierra el formulario: se ve como está ahora, junto con el aviso.
  const action = useBookingAction(me, booking, () => mode && view.close())
  const fields = useFields(booking.calendar_id)
  const notice = useRef<HTMLParagraphElement>(null)
  const [done, setDone] = useState(state?.created ? t.created : '')
  // De dónde se vino, con sus filtros; los pasos intermedios no lo cambian.
  const [back] = useState(state?.back ?? '/reservas')

  const confirmed = booking.status === 'confirmed'
  const closed = seenAt > Date.parse(booking.change_closes_at)
  const canOverride = me.permissions.includes('bookings.override_window')
  const open = (next: Mode) => {
    action.reset()
    setDone('')
    view.open(VIEWS[next])
  }
  const finish = (message: string) => {
    setDone(message)
    view.close()
  }
  const forms = {
    action,
    booking,
    onClose: () => {
      action.reset()
      view.close()
    },
    onDone: () => finish(texts.common.saved),
  }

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
  const facts: [string, string][] = [
    [texts.slots.calendar, booking.calendar_name],
    [texts.slots.resource, place(booking)],
    ...stamp(texts.attention.arrivedAt, booking.arrived_at),
    ...stamp(texts.attention.startedAt, booking.service_started_at),
    ...(fields.data ?? [])
      .filter(({ key }) => key in booking.extra_data)
      .map((field): [string, string] => [
        field.label,
        answer(field, booking.extra_data[field.key]),
      ]),
    [t.requestedBy, booking.requested_by],
  ]
  return (
    <Page
      title={booking.subject}
      pageTitle={t.one}
      width="list"
      focusTitle
      plain
      actions={
        <>
          <ButtonLink variant="secondary" icon="left" to={back}>
            {t.toList}
          </ButtonLink>
          {me.permissions.includes('bookings.read_all') && (
            <ButtonLink
              variant="secondary"
              icon="agenda"
              to={`/agenda?dia=${booking.start_at.slice(0, 10)}`}
              state={{ highlight: booking.id }}
            >
              {t.toAgenda}
            </ButtonLink>
          )}
        </>
      }
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <Panel className="relative space-y-5 overflow-hidden p-4 pl-6 sm:p-6 sm:pl-8">
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 m-0 w-1.5"
            style={{ background: `var(--cal-${booking.calendar_color})` }}
          />
          <p
            role="status"
            ref={notice}
            tabIndex={-1}
            className="text-ok font-semibold outline-none empty:absolute"
          >
            {done}
          </p>
          <RequestError error={action.error} />
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-lg font-bold first-letter:uppercase">{when(booking)}</p>
              {booking.timezone !== me.company.timezone && (
                <p className="text-muted text-sm">{texts.slots.timezone(booking.timezone)}</p>
              )}
            </div>
            <StatusLabel booking={booking} />
          </div>
          {booking.steps.length > 0 && (
            <div className="bg-bg rounded-xl p-4">
              <Attention
                steps={booking.steps}
                action={action}
                onConfirm={open}
                onStart={() => setDone('')}
                onDone={(message, step) => {
                  setDone(message)
                  // Al deshacer puede desaparecer el botón que tenía el foco.
                  if (step === 'undo-step') notice.current?.focus()
                }}
              />
            </div>
          )}
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {facts.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-muted text-sm">{label}</dt>
                <dd className="font-medium break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <QueryStatus query={fields} />
          {confirmed && (
            <p className="border-line text-muted border-t pt-4 text-sm">
              {started
                ? texts.attention.locked
                : !closed
                  ? t.until(formatInstant(booking.change_closes_at, booking.timezone))
                  : canOverride
                    ? t.exceptionHint
                    : t.closed}
            </p>
          )}
          {confirmed && (
            <Actions>
              {canMove && (
                <Button
                  icon="clock"
                  variant={booking.steps.length > 0 ? 'secondary' : 'primary'}
                  onClick={() => open('move')}
                >
                  {t.move}
                </Button>
              )}
              <Button variant="secondary" icon="edit" onClick={() => open('edit')}>
                {t.edit}
              </Button>
              {canMove && (
                <Button variant="secondary" icon="close" onClick={() => open('cancel')}>
                  {t.cancel}
                </Button>
              )}
            </Actions>
          )}
        </Panel>
        <div className="space-y-5">
          {confirmed && <Share bookingId={booking.id} text={confirmation(me, booking)} />}
          {me.permissions.includes('bookings.history') && <History me={me} booking={booking} />}
        </div>
      </div>
    </Page>
  )
}

function LoadedBooking({ me, id }: { me: Me; id: string }) {
  const view = useView()
  const mode = MODES.find((item) => VIEWS[item] === view.name)
  const booking = useBooking(id, mode === undefined)
  if (booking.data) {
    return (
      <Details
        me={me}
        booking={booking.data}
        seenAt={booking.dataUpdatedAt}
        mode={mode}
        view={view}
      />
    )
  }
  return (
    <Page title={t.one} width="list">
      <QueryStatus query={booking} skeleton />
    </Page>
  )
}

export function BookingPage({ me }: { me: Me }) {
  const { id = '' } = useParams()
  return <LoadedBooking key={id} me={me} id={id} />
}
