import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import type { BookingStatus, Me } from '../../shared/api/client'
import { addDays, daysBetween, today } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { Button, Card, ErrorMessage, Field, QueryStatus, Select } from '../../shared/ui/controls'
import { AffectedNotice } from './AffectedNotice'
import { BookingList } from './BookingList'
import { MAX_DAYS, MAX_SEARCH_DAYS, useAffected, useBookings, type BookingSearch } from './bookings'

const t = texts.bookings
const TYPING_PAUSE = 300
const STATUSES = Object.keys(t.statuses) as BookingStatus[]

export function BookingsPage({ me }: { me: Me }) {
  const navigate = useNavigate()
  const [search, setSearch] = useState<BookingSearch>(() => {
    const from = today(me.company.timezone)
    return { from, to: addDays(from, 30), status: '', text: '', offset: 0 }
  })
  const { from, to, status, offset } = search
  // Se espera una pausa al escribir para no consultar por cada letra.
  const [text, setText] = useState('')
  useEffect(() => {
    const next = text.trim()
    const timer = setTimeout(
      () =>
        setSearch((current) =>
          current.text === next ? current : { ...current, text: next, offset: 0 },
        ),
      TYPING_PAUSE,
    )
    return () => clearTimeout(timer)
  }, [text])
  const maxDays = search.text ? MAX_SEARCH_DAYS : MAX_DAYS
  const days = from && to ? daysBetween(from, to) + 1 : null
  const valid = days !== null && days >= 1 && days <= maxDays
  const bookings = useBookings(search, valid)
  const seesAll = me.permissions.includes('bookings.read_all')
  const filter = (changes: Partial<BookingSearch>) =>
    setSearch({ ...search, offset: 0, ...changes })
  const affected = useAffected(0, seesAll).data?.total ?? 0

  return (
    <Card title={seesAll ? t.title : t.mine}>
      <div className="space-y-4">
        {me.permissions.includes('bookings.create') && (
          <Button onClick={() => void navigate('/reservas/nueva')}>{t.create}</Button>
        )}
        {seesAll && <AffectedNotice message={affected > 0 && texts.affected.pending(affected)} />}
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
        <div className="grid gap-3 sm:grid-cols-3">
          <Field
            id="from"
            type="date"
            label={t.from}
            value={from}
            onChange={({ target }) => filter({ from: target.value })}
          />
          <Field
            id="to"
            type="date"
            label={t.to}
            value={to}
            onChange={({ target }) => filter({ to: target.value })}
          />
          <Select
            id="status"
            label={t.status}
            value={status}
            onChange={({ target }) => filter({ status: target.value as BookingSearch['status'] })}
          >
            <option value="">{t.all}</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {t.statuses[value]}
              </option>
            ))}
          </Select>
        </div>
        {days !== null && !valid && <ErrorMessage>{t.range(maxDays)}</ErrorMessage>}
        {valid && <QueryStatus query={bookings} skeleton />}
        {valid && bookings.data && (
          <BookingList
            page={bookings.data}
            empty={search.text ? t.notFound : t.empty}
            offset={offset}
            onOffset={(next) => setSearch({ ...search, offset: next })}
          />
        )}
      </div>
    </Card>
  )
}
