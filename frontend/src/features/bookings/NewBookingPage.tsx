import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import type { Calendar, Me, Resource, Slot } from '../../shared/api/client'
import { formatDay, formatTimes } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { Button, Card, QueryStatus, RequestError } from '../../shared/ui/controls'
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
    <Card title={t.details} focusTitle>
      <div className="space-y-4">
        <div>
          <p className="font-medium">
            {formatDay(slot.start_at.slice(0, 10))},{' '}
            {formatTimes(slot.start_at, slot.end_at, slot.timezone)}
          </p>
          <p className="text-muted break-words">
            {[calendar.name, resource && resourceLabel(resource)].filter(Boolean).join(' · ')}
          </p>
        </div>
        <QueryStatus query={fields} />
        <form onSubmit={submit} className="max-w-sm space-y-4">
          {fields.data && (
            <BookingFields
              subjectLabel={calendar.subject_label}
              fields={fields.data}
              values={values}
              onChange={onChange}
            />
          )}
          <RequestError error={error} />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" aria-disabled={pending}>
              {pending ? texts.common.saving : t.submit}
            </Button>
            <Button variant="secondary" onClick={onBack}>
              {t.otherSlot}
            </Button>
          </div>
        </form>
      </div>
    </Card>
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
  const [slot, setSlot] = useState<Slot | null>(null)
  const [returning, setReturning] = useState(false)
  // Lo escrito se conserva aunque haya que elegir otro horario.
  const [values, setValues] = useState(emptyValues)
  const calendar = calendars.find(({ id }) => id === search.calendarId) ?? calendars[0]!

  if (!slot) {
    return (
      <div key="slot" className={returning ? 'slide-previous' : ''}>
        <Card title={t.create} focusTitle={returning}>
          <div className="space-y-4">
            <p className="text-muted">{texts.slots.intro}</p>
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
              }}
            />
          </div>
        </Card>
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
          setSlot(null)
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
              onSuccess: ({ id }) => navigate(`/reservas/${id}`, { state: { created: true } }),
              onError: (error) => needsOtherSlot(error) && setSlot(null),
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
    <Card title={t.create}>
      <QueryStatus query={calendars} />
      {active && <QueryStatus query={resources} />}
      {active?.length === 0 && <p>{texts.slots.empty}</p>}
    </Card>
  )
}
