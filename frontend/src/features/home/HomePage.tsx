import { useState } from 'react'
import { Link } from 'react-router'

import type { Booking, Dashboard, Me } from '../../shared/api/client'
import { addDays, formatDay, formatTimes, formatWeekday } from '../../shared/dates'
import { formatNumber, formatRate } from '../../shared/format'
import { texts } from '../../shared/i18n/es'
import { ChartSection } from '../../shared/ui/charts/ChartSection'
import { Meter } from '../../shared/ui/charts/Meter'
import { Stat } from '../../shared/ui/charts/Stat'
import { Button, ButtonLink, QueryStatus } from '../../shared/ui/controls'
import { Icon } from '../../shared/ui/Icon'
import { Empty, Page, Section } from '../../shared/ui/layout'
import { AffectedNotice } from '../bookings/AffectedNotice'
import { useAffected } from '../bookings/bookings'
import { ProgressLabel } from '../bookings/StatusLabel'
import { resourceLabel } from '../catalog/catalog'
import { greetingAt, useDashboard } from './dashboard'
import { FirstSteps } from './FirstSteps'

const t = texts.home
/** Las que se comparan de un vistazo; el resto se pide. */
const SHOWN = 6

function Upcoming({
  bookings,
  today,
  timezone,
}: {
  bookings: Booking[]
  today: string
  timezone: string
}) {
  return (
    <ul className="-mx-2 space-y-1">
      {bookings.map((booking) => {
        const day = booking.start_at.slice(0, 10)
        return (
          <li
            key={booking.id}
            className="hover:bg-hover relative flex gap-3.5 rounded-xl px-2 py-2.5"
          >
            <span
              aria-hidden="true"
              className="w-1.5 shrink-0 rounded-full"
              style={{ background: `var(--cal-${booking.calendar_color})` }}
            />
            <div className="grid min-w-0 flex-1 gap-x-4 gap-y-0.5 sm:grid-cols-[7.5rem_minmax(0,1fr)_auto] sm:items-center">
              <p className="text-muted text-sm font-medium">
                {day !== today && <span className="block">{formatWeekday(day)}</span>}
                {formatTimes(booking.start_at, booking.end_at, booking.timezone)}
                {booking.timezone !== timezone && (
                  <span className="block text-xs font-normal">
                    {texts.slots.timezone(booking.timezone)}
                  </span>
                )}
              </p>
              <div className="min-w-0">
                <Link
                  to={`/reservas/${booking.id}`}
                  state={{ back: '/inicio' }}
                  className="focus-visible:after:outline-accent font-semibold break-words outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2"
                >
                  {booking.subject}
                </Link>
                <p className="text-muted text-sm break-words">
                  {booking.calendar_name} ·{' '}
                  {resourceLabel({
                    name: booking.resource_name,
                    location: booking.resource_location,
                  })}
                </p>
              </div>
              {/* Todas están confirmadas: solo importa quién llegó o está en atención. */}
              <div className="justify-self-start">
                <ProgressLabel booking={booking} />
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/** Hoy y los seis días siguientes; cada uno lleva a su agenda. */
function NextDays({ days, today }: { days: Dashboard['days']; today: string }) {
  const max = Math.max(1, ...days.map(({ total }) => total))
  return (
    <ul className="flex gap-1.5">
      {days.map(({ day, total }) => (
        <li key={day} className="min-w-0 flex-1">
          <Link
            to={`/agenda?dia=${day}`}
            className="hover:bg-hover focus-visible:outline-accent block rounded-lg pt-1 text-center focus-visible:outline-2"
          >
            <span className="sr-only">
              {formatDay(day)}: {texts.display.count(total)}
            </span>
            <span aria-hidden="true" className="flex h-36 flex-col items-center justify-end">
              <span className="text-sm font-semibold">{formatNumber(total)}</span>
              <span
                className={`grow-up mt-1 w-full max-w-6 rounded-t-[4px] ${day === today ? 'bg-accent' : 'bg-[color-mix(in_srgb,var(--accent)_42%,var(--surface))]'}`}
                style={{ height: `${(total / max) * 75}%` }}
              />
            </span>
            <span
              aria-hidden="true"
              className={`border-control block border-t pt-1.5 pb-1 text-xs leading-tight ${day === today ? 'font-bold' : 'text-muted'}`}
            >
              {day === today
                ? texts.agenda.today
                : formatWeekday(day)
                    .split(' ')
                    .map((part) => (
                      <span key={part} className="block">
                        {part}
                      </span>
                    ))}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function Occupancy({ resources }: { resources: Dashboard['resources'] }) {
  const [all, setAll] = useState(false)
  const shown = all ? resources : resources.slice(0, SHOWN)
  return (
    <div className="space-y-4">
      <ul className="space-y-3.5">
        {shown.map((resource) => (
          <li key={resource.id}>
            <p className="mb-1 flex justify-between gap-3 text-sm">
              <span className="min-w-0 font-medium break-words">{resourceLabel(resource)}</span>
              <span className="text-muted shrink-0">
                {texts.display.count(resource.total - resource.cancelled)}
              </span>
            </p>
            <Meter value={resource.occupancy} />
          </li>
        ))}
      </ul>
      {resources.length > SHOWN && (
        <Button variant="ghost" onClick={() => setAll(!all)}>
          {all ? texts.charts.fewer : texts.charts.all(resources.length)}
        </Button>
      )}
    </div>
  )
}

function Today({ me, data }: { me: Me; data: Dashboard }) {
  const { today, totals, resources } = data
  const yesterday = addDays(today, -1)
  return (
    <>
      <dl className="stagger grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label={t.stats.total} value={formatNumber(totals.total - totals.cancelled)}>
          {totals.cancelled > 0 && t.cancelled(totals.cancelled)}
        </Stat>
        <Stat label={t.stats.waiting} value={formatNumber(data.waiting)}>
          {t.stats.waitingHint}
        </Stat>
        <Stat label={t.stats.inService} value={formatNumber(data.in_service)} />
        <Stat label={t.stats.completed} value={formatNumber(totals.completed)} />
        <Stat label={t.stats.noShow} value={formatNumber(totals.no_show)} />
        <Stat label={t.stats.occupancy} value={formatRate(data.occupancy)}>
          {t.stats.occupancyHint}
        </Stat>
      </dl>
      {data.unclosed > 0 && (
        <p className="border-line bg-surface shadow-card flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border px-4 py-2">
          <span className="flex min-w-0 flex-1 basis-60 items-center gap-2.5">
            <Icon name="clock" className="text-muted size-5" />
            {t.unclosed(data.unclosed)}
          </span>
          <Link
            to={`/reservas?desde=${data.unclosed_since}&hasta=${yesterday}&estado=confirmed`}
            className="focus-visible:outline-accent inline-flex min-h-11 items-center rounded font-semibold underline underline-offset-4 focus-visible:outline-2"
          >
            {t.close}
          </Link>
        </p>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Section
          title={t.upcoming}
          actions={
            <ButtonLink variant="ghost" to="/agenda">
              {t.toAgenda}
            </ButtonLink>
          }
        >
          {data.upcoming.length > 0 ? (
            <Upcoming bookings={data.upcoming} today={today} timezone={me.company.timezone} />
          ) : (
            <Empty
              icon="agenda"
              action={
                me.permissions.includes('bookings.create') && (
                  <ButtonLink icon="plus" to="/reservas/nueva">
                    {texts.bookings.create}
                  </ButtonLink>
                )
              }
            >
              {t.noUpcoming}
            </Empty>
          )}
        </Section>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-1">
          <Section title={t.days}>
            <NextDays days={data.days} today={today} />
          </Section>
          {resources.length > 0 && (
            <ChartSection
              title={t.occupancy}
              table={{
                columns: [texts.slots.resource, texts.bookings.title, t.stats.occupancy],
                rows: resources.map((resource) => [
                  resourceLabel(resource),
                  resource.total - resource.cancelled,
                  formatRate(resource.occupancy),
                ]),
              }}
            >
              <Occupancy resources={resources} />
            </ChartSection>
          )}
        </div>
      </div>
    </>
  )
}

/** El estado del día, para quien ve todas las reservas (RF-29). */
export function HomePage({ me }: { me: Me }) {
  const dashboard = useDashboard()
  const affected = useAffected().data?.total ?? 0
  const { data } = dashboard
  const [now] = useState(() => new Date())
  const name = me.user.full_name.split(' ')[0]!
  return (
    <Page
      title={`${t.greeting[greetingAt(now, me.company.timezone)]}, ${name}`}
      pageTitle={t.title}
      intro={data && formatDay(data.today)}
      width="full"
      plain
      actions={
        me.permissions.includes('bookings.create') && (
          <ButtonLink icon="plus" to="/reservas/nueva">
            {texts.bookings.create}
          </ButtonLink>
        )
      }
    >
      <AffectedNotice message={affected > 0 && texts.affected.pending(affected)} />
      <QueryStatus query={dashboard} skeleton />
      {data && <FirstSteps me={me} hasBookings={data.totals.total > 0} />}
      {data && <Today me={me} data={data} />}
    </Page>
  )
}
