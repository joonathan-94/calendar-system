import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import type { Calendar, Me, Resource, Slot } from '../../shared/api/client'
import { formatDay, formatTimes } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { Actions, Button, QueryStatus, RequestError } from '../../shared/ui/controls'
import { Empty, Page } from '../../shared/ui/layout'
import { useView } from '../../shared/ui/view'
import { resourceLabel, useCalendars, useFields, useResources } from '../catalog/catalog'
import { SlotFinder, startSearch } from '../slots/SlotFinder'
import { BookingFields } from './BookingFields'
import {
  emptyValues,
  needsOtherSlot,
  toExtraData,
  useCreateBooking,
  type FormValues,
} from './bookings'

const t = texts.bookings

/** En qué paso va: primero el horario, después los datos. */
function Steps({ current }: { current: 0 | 1 }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm font-semibold">
      {t.steps.map((step, index) => (
        <li
          key={step}
          aria-current={index === current ? 'step' : undefined}
          className={`flex items-center gap-2 ${index === current ? '' : 'text-muted'}`}
        >
          {index > 0 && <span aria-hidden="true" className="bg-edge mr-1 h-px w-8" />}
          <span
            aria-hidden="true"
            className={`inline-flex size-6 items-center justify-center rounded-full text-xs ${index <= current ? 'bg-accent text-on-accent' : 'bg-hover'}`}
          >
            {index + 1}
          </span>
          {step}
        </li>
      ))}
    </ol>
  )
}

function DetailsForm({
  calendar,
  slot,
  resource,
  values,
  onChange,
  onSubmit,
  onBack,
  pending,
  error,
}: {
  calendar: Calendar
  slot: Slot
  resource?: Resource
  values: FormValues
  onChange: (values: FormValues) => void
  onSubmit: (extra: ReturnType<typeof toExtraData>) => void
  onBack: () => void
  pending: boolean
  error: Error | null
}) {
  const fields = useFields(calendar.id)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!pending && fields.data) onSubmit(toExtraData(fields.data, values))
  }
  return (
    <Page title={t.details} focusTitle>
      <div className="space-y-5">
        <Steps current={1} />
        <div
          className="bg-accent-soft rounded-xl border-l-[6px] px-4 py-3"
          style={{ borderColor: `var(--cal-${calendar.color})` }}
        >
          <p className="font-bold first-letter:uppercase">
            {formatDay(slot.start_at.slice(0, 10))},{' '}
            {formatTimes(slot.start_at, slot.end_at, slot.timezone)}
          </p>
          <p className="text-muted break-words">
            {[calendar.name, resource && resourceLabel(resource)].filter(Boolean).join(' · ')}
          </p>
        </div>
        <QueryStatus query={fields} />
        <form onSubmit={submit} className="max-w-md space-y-5">
          {fields.data && (
            <BookingFields
              subjectLabel={calendar.subject_label}
              fields={fields.data}
              values={values}
              onChange={onChange}
            />
          )}
          <RequestError error={error} />
          <Actions>
            <Button type="submit" aria-disabled={pending}>
              {pending ? texts.common.saving : t.submit}
            </Button>
            <Button variant="secondary" onClick={onBack}>
              {t.otherSlot}
            </Button>
          </Actions>
        </form>
      </div>
    </Page>
  )
}

function Wizard({
  me,
  calendars,
  resources,
}: {
  me: Me
  calendars: Calendar[]
  resources: Resource[]
}) {
  const navigate = useNavigate()
  const create = useCreateBooking(me)
  const [params] = useSearchParams()
  const [search, setSearch] = useState(() => {
    // Al venir de la agenda se parte de lo que se estaba viendo.
    const resourceId = params.get('recurso') ?? ''
    const attends = ({ resource_ids }: Calendar) => !resourceId || resource_ids.includes(resourceId)
    const asked = calendars.find(({ id }) => id === params.get('calendario'))
    const start = asked ?? calendars.find(attends) ?? calendars[0]!
    return startSearch(me, start.id, {
      day: params.get('dia'),
      resourceId: attends(start) ? resourceId : '',
    })
  })
  const view = useView()
  const [slot, setSlot] = useState<Slot | null>(null)
  const [returning, setReturning] = useState(false)
  // Lo escrito se conserva aunque haya que elegir otro horario.
  const [values, setValues] = useState(emptyValues)
  const calendar = calendars.find(({ id }) => id === search.calendarId) ?? calendars[0]!

  // El segundo paso está en la dirección: el botón atrás vuelve al primero sin perder nada.
  if (!slot || view.name !== 'datos') {
    return (
      <div key="slot" className={returning ? 'slide-previous' : ''}>
        <Page title={t.create} intro={texts.slots.intro} width="list" focusTitle={returning}>
          <div className="space-y-6">
            <Steps current={0} />
            <RequestError error={create.error} />
            <SlotFinder
              me={me}
              calendars={calendars}
              resources={resources}
              search={search}
              onSearch={(next) => {
                if (next.calendarId !== search.calendarId) setValues({ ...values, extra: {} })
                setSearch(next)
              }}
              onPick={(next) => {
                create.reset()
                setReturning(true)
                setSlot(next)
                view.open('datos')
              }}
            />
          </div>
        </Page>
      </div>
    )
  }
  return (
    <div key="details" className="slide-next">
      <DetailsForm
        calendar={calendar}
        slot={slot}
        resource={resources.find(({ id }) => id === slot.resource_id)}
        values={values}
        onChange={setValues}
        onBack={() => {
          create.reset()
          view.close()
        }}
        pending={create.isPending}
        error={create.error}
        onSubmit={(extra_data) =>
          create.mutate(
            {
              calendar_id: calendar.id,
              resource_id: slot.resource_id,
              start_at: slot.start_at,
              blocks: search.blocks,
              subject: values.subject,
              extra_data,
            },
            {
              onSuccess: ({ id }) =>
                navigate(`/reservas/${id}`, { replace: true, state: { created: true } }),
              onError: (error) => needsOtherSlot(error) && view.close(),
            },
          )
        }
      />
    </div>
  )
}

export function NewBookingPage({ me }: { me: Me }) {
  const calendars = useCalendars()
  const resources = useResources()
  const active = calendars.data?.filter(({ is_active }) => is_active)
  if (active && active.length > 0 && resources.data) {
    return <Wizard me={me} calendars={active} resources={resources.data} />
  }
  return (
    <Page title={t.create} width="list">
      <QueryStatus query={calendars} skeleton />
      {active && <QueryStatus query={resources} skeleton />}
      {active?.length === 0 && <Empty icon="layers">{texts.slots.empty}</Empty>}
    </Page>
  )
}
