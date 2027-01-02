import { useSearchParams } from 'react-router'

import type { BookingStatus, Me } from '../../shared/api/client'
import { addDays, daysBetween, today } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { ButtonLink, ErrorMessage, Field, QueryStatus, Select } from '../../shared/ui/controls'
import { Page } from '../../shared/ui/layout'
import { useTyping } from '../../shared/ui/typing'
import { usePageOffset } from '../../shared/ui/view'
import { AffectedNotice } from './AffectedNotice'
import { BookingList } from './BookingList'
import {
  MAX_DAYS,
  MAX_SEARCH_DAYS,
  PAGE_SIZE,
  useAffected,
  useBookings,
  type BookingSearch,
} from './bookings'

const t = texts.bookings
const STATUSES = Object.keys(t.statuses) as BookingStatus[]
const DEFAULT_DAYS = 30

/** Los filtros viven en la dirección: se conservan al abrir una reserva y volver. */
export function BookingsPage({ me }: { me: Me }) {
  const [params, setParams] = useSearchParams()
  const [offset, setOffset] = usePageOffset(PAGE_SIZE)
  const start = today(me.company.timezone)
  const search: BookingSearch = {
    from: params.get('desde') ?? start,
    to: params.get('hasta') ?? addDays(start, DEFAULT_DAYS),
    status: STATUSES.find((status) => status === params.get('estado')) ?? '',
    text: params.get('texto') ?? '',
    offset,
  }
  function filter(name: 'desde' | 'hasta' | 'estado' | 'texto', value: string) {
    const next = new URLSearchParams(params)
    // Una fecha a medio escribir llega vacía: no es lo mismo que no haberla elegido.
    if (value || name === 'desde' || name === 'hasta') next.set(name, value)
    else next.delete(name)
    next.delete('pagina')
    setParams(next, { replace: true })
  }
  const [text, setText] = useTyping(search.text, (value) => filter('texto', value))

  const { from, to, status } = search
  const maxDays = search.text ? MAX_SEARCH_DAYS : MAX_DAYS
  const days = from && to ? daysBetween(from, to) + 1 : null
  const valid = days !== null && days >= 1 && days <= maxDays
  const bookings = useBookings(search, valid)
  const seesAll = me.permissions.includes('bookings.read_all')
  const affected = useAffected(0, seesAll).data?.total ?? 0
  const filtered = ['desde', 'hasta', 'estado', 'texto'].some((name) => params.has(name))

  return (
    <Page
      title={seesAll ? t.title : t.mine}
      width="list"
      actions={
        me.permissions.includes('bookings.create') && (
          <ButtonLink icon="plus" to="/reservas/nueva">
            {t.create}
          </ButtonLink>
        )
      }
    >
      <div className="space-y-5">
        {seesAll && <AffectedNotice message={affected > 0 && texts.affected.pending(affected)} />}
        <div className="grid grid-cols-2 items-start gap-3 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
          <div className="col-span-2 lg:col-span-1">
            <Field
              id="text"
              type="search"
              label={t.search}
              hint={t.searchHint}
              required={false}
              value={text}
              maxLength={120}
              autoComplete="off"
              onChange={({ target }) => setText(target.value)}
            />
          </div>
          <Field
            id="from"
            type="date"
            label={t.from}
            value={from}
            onChange={({ target }) => filter('desde', target.value)}
          />
          <Field
            id="to"
            type="date"
            label={t.to}
            value={to}
            onChange={({ target }) => filter('hasta', target.value)}
          />
          <div className="col-span-2 lg:col-span-1">
            <Select
              id="status"
              label={t.status}
              value={status}
              onChange={({ target }) => filter('estado', target.value)}
            >
              <option value="">{t.all}</option>
              {STATUSES.map((value) => (
                <option key={value} value={value}>
                  {t.statuses[value]}
                </option>
              ))}
            </Select>
          </div>
        </div>
        {filtered && (
          <ButtonLink variant="secondary" icon="close" to="/reservas" replace>
            {t.clear}
          </ButtonLink>
        )}
        {days !== null && !valid && <ErrorMessage>{t.range(maxDays)}</ErrorMessage>}
        {valid && <QueryStatus query={bookings} skeleton />}
        {valid && bookings.data && (
          <BookingList
            page={bookings.data}
            busy={bookings.isPlaceholderData}
            empty={search.text ? t.notFound : t.empty}
            offset={offset}
            companyTimezone={me.company.timezone}
            onOffset={setOffset}
          />
        )}
      </div>
    </Page>
  )
}
