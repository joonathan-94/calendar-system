import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'

import type { AgendaBooking, AgendaResource, Booking, Me } from '../../shared/api/client'
import { addDays, formatDay, formatShortDay, today } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { Button, Card, Field, QueryStatus, RequestError, Select } from '../../shared/ui/controls'
import { useMediaQuery } from '../../shared/ui/media'
import { AffectedNotice } from '../bookings/AffectedNotice'
import { useAffected, useBookingAction } from '../bookings/bookings'
import { resourceLabel, useCalendars, useResources } from '../catalog/catalog'
import { useAgenda, weekOf, type AgendaSearch } from './agenda'
import { DayGrid } from './DayGrid'
import { DayList } from './DayList'
import { EntryCard } from './EntryCard'

const t = texts.agenda
const UNDO_TIME = 10_000
/** Desde aquí caben columnas por recurso (docs/09 §4). */
const COLUMNS = '(min-width: 48rem)'
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

type Done = { booking: Booking; message: string }

function useAgendaSearch(me: Me): [AgendaSearch, (changes: Partial<AgendaSearch>) => void] {
  const [params, setParams] = useSearchParams()
  const asked = params.get('dia') ?? ''
  const search: AgendaSearch = {
    day:
      ISO_DAY.test(asked) && !Number.isNaN(Date.parse(asked)) ? asked : today(me.company.timezone),
    view: params.get('vista') === 'semana' ? 'week' : 'day',
    calendarId: params.get('calendario') ?? '',
    resourceId: params.get('recurso') ?? '',
  }
  function change(changes: Partial<AgendaSearch>) {
    const next = { ...search, ...changes }
    setParams({
      dia: next.day,
      ...(next.view === 'week' && { vista: 'semana' }),
      ...(next.calendarId && { calendario: next.calendarId }),
      ...(next.resourceId && { recurso: next.resourceId }),
    })
  }
  return [search, change]
}

/** Confirma el paso registrado y permite deshacerlo; después sigue disponible en el detalle. */
function DoneNotice({
  me,
  done: { booking, message },
  onUndone,
}: {
  me: Me
  done: Done
  onUndone: (done: Done) => void
}) {
  const action = useBookingAction(me, booking)
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p>
          {message} <span className="break-words">{booking.subject}</span>
        </p>
        <RequestError error={action.error} />
      </div>
      {booking.steps.includes('undo-step') && !action.error && (
        <Button
          variant="secondary"
          aria-disabled={action.isPending}
          onClick={() => {
            if (action.isPending) return
            action.mutate(
              { kind: 'step', step: 'undo-step' },
              {
                onSuccess: (saved) =>
                  // Un solo paso atrás desde aquí; el resto, en el detalle.
                  onUndone({
                    booking: { ...saved, steps: [] },
                    message: texts.attention.done['undo-step'],
                  }),
              },
            )
          }}
        >
          {texts.attention.steps['undo-step']}
        </Button>
      )}
    </div>
  )
}

function EntryDialog({
  me,
  booking,
  resource,
  onDone,
  onClose,
}: {
  me: Me
  booking: AgendaBooking
  resource?: AgendaResource
  onDone: (saved: Booking, message: string) => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  // Se cierra antes de quitarlo de la página: así el foco vuelve a la reserva.
  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={booking.subject}
      onClose={() => !dialog.current?.open && onClose()}
      className="pop bg-surface text-text border-line m-auto w-full max-w-sm space-y-4 rounded-xl border p-4 backdrop:bg-black/40"
    >
      <EntryCard me={me} booking={booking} resource={resource} onDone={onDone} />
      <Button variant="secondary" onClick={onClose}>
        {texts.help.close}
      </Button>
    </dialog>
  )
}

export function AgendaPage({ me }: { me: Me }) {
  const navigate = useNavigate()
  const highlight = (useLocation().state as { highlight?: string } | null)?.highlight
  const [search, change] = useAgendaSearch(me)
  const { day, view, calendarId, resourceId } = search
  const agenda = useAgenda(search)
  const calendars = useCalendars()
  const resources = useResources()
  const affected = useAffected().data?.total ?? 0
  const columns = useMediaQuery(COLUMNS)
  const [selected, setSelected] = useState<string | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  const [direction, setDirection] = useState<'next' | 'previous' | null>(null)

  useEffect(() => {
    if (!done) return
    const timer = setTimeout(() => setDone(null), UNDO_TIME)
    return () => clearTimeout(timer)
  }, [done])

  const current = today(me.company.timezone)
  const week = weekOf(day)
  const go = (next: string) => {
    setDirection(next > day ? 'next' : 'previous')
    change({ day: next })
  }
  const jump = view === 'week' ? 7 : 1
  const calendar = calendars.data?.find(({ id }) => id === calendarId)
  const options = resources.data?.filter(
    ({ id, is_active }) =>
      id === resourceId || (is_active && (!calendar || calendar.resource_ids.includes(id))),
  )
  const finish = (booking: Booking, message: string) => {
    setSelected(null)
    setDone({ booking, message })
  }
  const open = agenda.data?.bookings.find(({ id }) => id === selected)
  const create = () => {
    const params = new URLSearchParams({ dia: day < current ? current : day })
    if (calendarId) params.set('calendario', calendarId)
    if (resourceId) params.set('recurso', resourceId)
    void navigate(`/reservas/nueva?${params}`)
  }

  return (
    <Card title={t.title}>
      <div className="space-y-4">
        <AffectedNotice message={affected > 0 && texts.affected.pending(affected)} />
        <div className="flex flex-wrap items-end gap-3">
          {me.permissions.includes('bookings.create') && (
            <Button onClick={create}>{texts.bookings.create}</Button>
          )}
          <div role="group" aria-label={t.view} className="flex">
            {(['day', 'week'] as const).map((value) => (
              <Button
                key={value}
                variant={view === value ? 'primary' : 'secondary'}
                aria-pressed={view === value}
                onClick={() => {
                  setDirection(null)
                  change({ view: value })
                }}
              >
                {t.views[value]}
              </Button>
            ))}
          </div>
          <div role="group" aria-label={t.dates} className="flex flex-wrap items-end gap-3">
            <Button
              variant="secondary"
              aria-label={t.previous[view]}
              onClick={() => go(addDays(day, -jump))}
            >
              ←
            </Button>
            <Button variant="secondary" onClick={() => go(current)}>
              {t.today}
            </Button>
            <Button
              variant="secondary"
              aria-label={t.next[view]}
              onClick={() => go(addDays(day, jump))}
            >
              →
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1">
            <Field
              id="day"
              type="date"
              label={texts.slots.date}
              value={day}
              onChange={({ target }) => target.value && go(target.value)}
            />
          </div>
          <Select
            id="calendar"
            label={texts.slots.calendar}
            value={calendarId}
            onChange={({ target }) => change({ calendarId: target.value, resourceId: '' })}
          >
            <option value="">{texts.bookings.all}</option>
            {calendars.data?.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
          <Select
            id="resource"
            label={texts.slots.resource}
            value={resourceId}
            onChange={({ target }) => change({ resourceId: target.value })}
          >
            <option value="">{texts.bookings.all}</option>
            {options?.map((resource) => (
              <option key={resource.id} value={resource.id}>
                {resourceLabel(resource)}
              </option>
            ))}
          </Select>
        </div>
        <QueryStatus query={agenda} skeleton />
        {agenda.data && (
          <div
            key={`${view} ${day}`}
            aria-busy={agenda.isPlaceholderData}
            className={`space-y-3 ${direction ? `slide-${direction}` : ''}`}
          >
            {view === 'day' && <h2 className="text-lg font-semibold">{formatDay(day)}</h2>}
            {view === 'day' && columns && agenda.data.resources.length > 0 && (
              <>
                <DayGrid
                  // Al llegar los datos del día se ubica de nuevo en la hora actual.
                  key={String(agenda.isPlaceholderData)}
                  agenda={agenda.data}
                  day={day}
                  now={agenda.dataUpdatedAt}
                  calendarId={calendarId}
                  highlight={highlight}
                  companyTimezone={me.company.timezone}
                  onOpen={({ id }) => setSelected(id)}
                />
                <p className="text-muted text-sm">{t.legend}</p>
              </>
            )}
            {view === 'day' && !(columns && agenda.data.resources.length > 0) && (
              <DayList
                me={me}
                agenda={agenda.data}
                day={day}
                calendarId={calendarId}
                highlight={highlight}
                onDone={finish}
              />
            )}
            {view === 'week' && (
              // Según el espacio que queda, no el de la pantalla: la ayuda puede estar abierta.
              <div className="@container">
                <div className="grid gap-4 @6xl:grid-cols-7 @6xl:gap-2">
                  {week.map((item) => (
                    <section key={item} className="min-w-0 space-y-3">
                      <h2>
                        <button
                          type="button"
                          aria-current={item === current ? 'date' : undefined}
                          onClick={() => {
                            setDirection(null)
                            change({ day: item, view: 'day' })
                          }}
                          className={`focus-visible:outline-accent min-h-11 text-left font-semibold underline focus-visible:outline-2 ${item === current ? 'text-accent' : ''}`}
                        >
                          {formatShortDay(item)}
                          {item === current && ` · ${t.today}`}
                        </button>
                      </h2>
                      <DayList
                        me={me}
                        agenda={agenda.data}
                        day={item}
                        calendarId={calendarId}
                        highlight={highlight}
                        onDone={finish}
                      />
                    </section>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        <div
          role="status"
          className={
            done ? 'border-control bg-surface sticky bottom-4 rounded-lg border p-3 shadow-lg' : ''
          }
        >
          {done && <DoneNotice key={done.booking.version} me={me} done={done} onUndone={setDone} />}
        </div>
      </div>
      {open && (
        <EntryDialog
          me={me}
          booking={open}
          resource={agenda.data?.resources.find(({ id }) => id === open.resource_id)}
          onDone={finish}
          onClose={() => setSelected(null)}
        />
      )}
    </Card>
  )
}
