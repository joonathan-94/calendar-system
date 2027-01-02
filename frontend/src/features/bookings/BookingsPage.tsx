import { useState } from 'react'
import { Link, useNavigate } from 'react-router'

import type { BookingStatus, Me } from '../../shared/api/client'
import { addDays, daysBetween, formatDay, formatTimes, today } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { Button, Card, ErrorMessage, Field, QueryStatus, Select } from '../../shared/ui/controls'
import { ItemList } from '../catalog/ItemList'
import { resourceLabel } from '../catalog/catalog'
import { StatusLabel } from './StatusLabel'
import { MAX_DAYS, PAGE_SIZE, useBookings, type BookingSearch } from './bookings'

const t = texts.bookings
const STATUSES = Object.keys(t.statuses) as BookingStatus[]

export function BookingsPage({ me }: { me: Me }) {
  const navigate = useNavigate()
  const [search, setSearch] = useState<BookingSearch>(() => {
    const from = today(me.company.timezone)
    return { from, to: addDays(from, 30), status: '', offset: 0 }
  })
  const { from, to, status, offset } = search
  const days = from && to ? daysBetween(from, to) + 1 : null
  const valid = days !== null && days >= 1 && days <= MAX_DAYS
  const bookings = useBookings(search, valid)
  const seesAll = me.permissions.includes('bookings.read_all')
  const filter = (changes: Partial<BookingSearch>) =>
    setSearch({ ...search, offset: 0, ...changes })
  const total = bookings.data?.total ?? 0

  return (
    <Card title={seesAll ? t.title : t.mine}>
      <div className="space-y-4">
        {me.permissions.includes('bookings.create') && (
          <Button onClick={() => void navigate('/reservas/nueva')}>{t.create}</Button>
        )}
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
        {days !== null && !valid && <ErrorMessage>{t.range(MAX_DAYS)}</ErrorMessage>}
        {valid && <QueryStatus query={bookings} />}
        {valid && bookings.data && (
          <ItemList
            items={bookings.data.items}
            empty={t.empty}
            render={(booking) => (
              <div className="flex min-w-0 gap-3">
                <span
                  aria-hidden="true"
                  className="w-1.5 shrink-0 rounded-full"
                  style={{ background: `var(--cal-${booking.calendar_color})` }}
                />
                <div className="min-w-0">
                  <p className="text-muted text-sm">
                    {formatDay(booking.start_at.slice(0, 10))},{' '}
                    {formatTimes(booking.start_at, booking.end_at, booking.timezone)}
                  </p>
                  <Link
                    to={`/reservas/${booking.id}`}
                    className={`text-accent focus-visible:outline-accent inline-flex min-h-11 max-w-full items-center font-medium break-words focus-visible:outline-2 ${booking.status === 'cancelled' ? 'line-through' : 'underline'}`}
                  >
                    {booking.subject}
                  </Link>
                  <p className="text-sm break-words">
                    <StatusLabel status={booking.status} /> · {booking.calendar_name} ·{' '}
                    {resourceLabel({
                      name: booking.resource_name,
                      location: booking.resource_location,
                    })}
                  </p>
                </div>
              </div>
            )}
          />
        )}
        {valid && total > PAGE_SIZE && (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              disabled={offset === 0}
              onClick={() => setSearch({ ...search, offset: offset - PAGE_SIZE })}
            >
              {texts.users.previous}
            </Button>
            <span>{texts.users.range(offset + 1, Math.min(offset + PAGE_SIZE, total), total)}</span>
            <Button
              variant="secondary"
              disabled={offset + PAGE_SIZE >= total}
              onClick={() => setSearch({ ...search, offset: offset + PAGE_SIZE })}
            >
              {texts.users.next}
            </Button>
          </div>
        )}
      </div>
    </Card>
  )
}
