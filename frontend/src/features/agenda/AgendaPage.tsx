import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'

import type { AgendaBooking, AgendaResource, Booking, Me } from '../../shared/api/client'
import { addDays, formatDay, formatShortDay, today } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import {
  Button,
  ButtonLink,
  Field,
  IconButton,
  QueryStatus,
  RequestError,
  Segment,
  Select,
  segments,
} from '../../shared/ui/controls'
import { DayStrip } from '../../shared/ui/DayStrip'
import { Page, Panel } from '../../shared/ui/layout'
import { useMediaQuery } from '../../shared/ui/media'
import { AffectedNotice } from '../bookings/AffectedNotice'
import { useAffected, useBookingAction } from '../bookings/bookings'
import { resourceLabel, useCalendars, useResources } from '../catalog/catalog'
import { useAgenda, weekOf, type AgendaSearch } from './agenda'
import { DayGrid } from './DayGrid'
import { DayList } from './DayList'
import { DaySummary } from './DaySummary'
import { EntryCard } from './EntryCard'

const t = texts.agenda
const UNDO_TIME = 10_000
/** Desde aquí caben columnas por recurso (docs/09 §4). */
const COLUMNS = '(min-width: 48rem)'
/** Por día en la vista semanal: en un teléfono es un resumen, no una lista sin fin. */
const SHOWN = 25
const SHOWN_NARROW = 3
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
      className="pop bg-raised text-text border-line shadow-pop m-auto w-full max-w-sm space-y-4 rounded-2xl border p-5 backdrop:bg-black/40"
    >
      <EntryCard me={me} booking={booking} resource={resource} onDone={onDone} />
      <Button variant="secondary" onClick={onClose}>
        {texts.help.close}
      </Button>
    </dialog>
  )
}

export function AgendaPage({ me }: { me: Me }) {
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
  // En un teléfono los filtros se guardan para dejar a la vista las reservas.
  const [filtering, setFiltering] = useState(false)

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
  const filtersOn = [calendarId, resourceId].filter(Boolean).length
  const create = new URLSearchParams({ dia: day < current ? current : day })
  if (calendarId) create.set('calendario', calendarId)
  if (resourceId) create.set('recurso', resourceId)

  return (
    <Page
      title={t.title}
      width="full"
      plain
      actions={
        me.permissions.includes('bookings.create') && (
          <ButtonLink icon="plus" to={`/reservas/nueva?${create}`}>
            {texts.bookings.create}
          </ButtonLink>
        )
      }
    >
      <AffectedNotice message={affected > 0 && texts.affected.pending(affected)} />
      <Panel className="space-y-4 p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-3 sm:gap-x-4">
          <div role="group" aria-label={t.view} className={segments}>
            {(['day', 'week'] as const).map((value) => (
              <Segment
                key={value}
                pressed={view === value}
                onClick={() => {
                  setDirection(null)
                  change({ view: value })
                }}
              >
                {t.views[value]}
              </Segment>
            ))}
          </div>
          <div role="group" aria-label={t.dates} className="flex items-center sm:gap-1">
            <IconButton
              icon="left"
              label={t.previous[view]}
              onClick={() => go(addDays(day, -jump))}
            />
            <Button variant="secondary" onClick={() => go(current)}>
              {t.today}
            </Button>
            <IconButton icon="right" label={t.next[view]} onClick={() => go(addDays(day, jump))} />
          </div>
          <div className="ml-auto sm:hidden">
            <Button
              variant="secondary"
              aria-expanded={filtering}
              aria-controls="agenda-filters"
              onClick={() => setFiltering(!filtering)}
            >
              {filtersOn > 0 ? t.filtersOn(filtersOn) : t.filters}
            </Button>
          </div>
          <div
            id="agenda-filters"
            className={`min-w-0 flex-1 basis-[34rem] grid-cols-[repeat(auto-fit,minmax(min(11rem,100%),1fr))] gap-3 ${filtering ? 'fade-in grid' : 'hidden sm:grid'}`}
          >
            <Field
              id="day"
              type="date"
              quiet
              label={texts.slots.date}
              value={day}
              onChange={({ target }) => target.value && go(target.value)}
            />
            <Select
              id="calendar"
              quiet
              label={texts.slots.calendar}
              value={calendarId}
              onChange={({ target }) => change({ calendarId: target.value, resourceId: '' })}
            >
              <option value="">{t.allCalendars}</option>
              {calendars.data?.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
            <Select
              id="resource"
              quiet
              label={texts.slots.resource}
              value={resourceId}
              onChange={({ target }) => change({ resourceId: target.value })}
            >
              <option value="">{t.allResources}</option>
              {options?.map((resource) => (
                <option key={resource.id} value={resource.id}>
                  {resourceLabel(resource)}
                </option>
              ))}
            </Select>
          </div>
        </div>
        {view === 'day' && !columns && (
          <DayStrip
            label={t.days}
            days={week}
            selected={day}
            today={current}
            onSelect={(next) => next !== day && go(next)}
          />
        )}
        <QueryStatus query={agenda} skeleton />
        {agenda.data && (
          <div
            key={`${view} ${day}`}
            aria-busy={agenda.isPlaceholderData}
            className={`space-y-3 ${direction ? `slide-${direction}` : ''}`}
          >
            {view === 'day' && (
              <h2 className="text-lg font-bold first-letter:uppercase">{formatDay(day)}</h2>
            )}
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
                <div className="stagger grid items-start gap-5 @xl:grid-cols-2 @3xl:grid-cols-3 @4xl:grid-cols-7 @4xl:gap-2">
                  {week.map((item) => {
                    const [weekday, date] = formatShortDay(item).split(', ')
                    const openDay = () => {
                      setDirection(null)
                      change({ day: item, view: 'day' })
                    }
                    return (
                      <section key={item} className="min-w-0 space-y-2">
                        <h2>
                          <button
                            type="button"
                            aria-current={item === current ? 'date' : undefined}
                            onClick={openDay}
                            className={`pressable hover:bg-hover focus-visible:outline-accent min-h-11 w-full rounded-[10px] px-2 py-1 text-left text-sm leading-snug focus-visible:outline-2 ${item === current ? 'bg-accent-soft text-accent' : ''}`}
                          >
                            <span className="block font-bold first-letter:uppercase">
                              {weekday}
                            </span>
                            <span className="sr-only">, </span>
                            {date}
                            {item === current && ` · ${t.today}`}
                          </button>
                        </h2>
                        <DaySummary
                          agenda={agenda.data}
                          day={item}
                          calendarId={calendarId}
                          companyTimezone={me.company.timezone}
                          highlight={highlight}
                          shown={columns ? SHOWN : SHOWN_NARROW}
                          onOpen={({ id }) => setSelected(id)}
                          onOpenDay={openDay}
                        />
                      </section>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}
        <div
          role="status"
          className={
            done
              ? 'enter bg-raised border-edge shadow-pop sticky bottom-4 z-30 rounded-xl border p-3 pl-4'
              : 'empty:absolute'
          }
        >
          {done && <DoneNotice key={done.booking.version} me={me} done={done} onUndone={setDone} />}
        </div>
      </Panel>
      {open && (
        <EntryDialog
          me={me}
          booking={open}
          resource={agenda.data?.resources.find(({ id }) => id === open.resource_id)}
          onDone={finish}
          onClose={() => setSelected(null)}
        />
      )}
    </Page>
  )
}
