import { useState } from 'react'
import { useSearchParams } from 'react-router'

import type { Me, Report } from '../../shared/api/client'
import { daysBetween, formatDate, today } from '../../shared/dates'
import { formatNumber, formatRate, NO_DATA } from '../../shared/format'
import { texts } from '../../shared/i18n/es'
import { ChartSection, DataTable } from '../../shared/ui/charts/ChartSection'
import { Heatmap } from '../../shared/ui/charts/Heatmap'
import { Meter } from '../../shared/ui/charts/Meter'
import { StackedColumns, type Series } from '../../shared/ui/charts/StackedColumns'
import { Stat } from '../../shared/ui/charts/Stat'
import {
  Button,
  ErrorMessage,
  Field,
  QueryStatus,
  RequestError,
  Select,
} from '../../shared/ui/controls'
import { Empty, Page, Panel, Section } from '../../shared/ui/layout'
import { resourceLabel, useCalendars, useResources } from '../catalog/catalog'
import {
  bucketsOf,
  groupingFor,
  MAX_DAYS,
  PRESETS,
  presetRange,
  useExport,
  useReport,
  weekHours,
  type Range,
  type ReportSearch,
} from './reports'

const t = texts.reports
const DEFAULT = '30'
const CUSTOM = 'fechas'
/** Los que se comparan de un vistazo; el resto se pide. */
const SHOWN = 10

// Siempre en el mismo orden y con el mismo color que en el resto del sistema.
const SERIES: Series[] = (['completed', 'confirmed', 'no_show', 'cancelled'] as const).map(
  (key) => ({ key, label: t.statuses[key], color: `var(--st-${key})` }),
)

/** El cambio frente al período anterior, en palabras y con signo. */
function Change({
  now,
  before,
  rate = false,
}: {
  now: number | null
  before: number | null
  rate?: boolean
}) {
  if (now === null || before === null || (!rate && before === 0)) return <>{t.noPrevious}</>
  // Un porcentaje se compara en puntos: «subió 50 %» de un 2 % confunde.
  const change = Math.round((rate ? now - before : now / before - 1) * 100)
  if (change === 0) return <>{t.same}</>
  return (
    <>
      <span aria-hidden="true">{change > 0 ? '▲' : '▼'} </span>
      <span className="text-text font-semibold">
        {rate ? t.points(Math.abs(change)) : formatRate(Math.abs(change) / 100)}
      </span>{' '}
      {change > 0 ? t.more : t.less}
    </>
  )
}

function Summary({ current, previous }: Pick<Report, 'current' | 'previous'>) {
  const now = current.totals
  const before = previous.totals
  return (
    <dl className="stagger flex flex-wrap gap-3 *:flex-1 *:basis-36 sm:*:basis-44">
      <Stat label={texts.bookings.title} value={formatNumber(now.total)}>
        <Change now={now.total} before={before.total} />
      </Stat>
      <Stat label={t.occupancy} value={formatRate(current.occupancy)}>
        <Change rate now={current.occupancy} before={previous.occupancy} />
      </Stat>
      <Stat label={t.noShow} value={formatRate(now.no_show_rate)}>
        <Change rate now={now.no_show_rate} before={before.no_show_rate} />
      </Stat>
      <Stat label={t.cancelled} value={formatRate(now.cancel_rate)}>
        <Change rate now={now.cancel_rate} before={before.cancel_rate} />
      </Stat>
      <Stat
        label={t.wait}
        value={now.average_wait === null ? NO_DATA : t.minutes(Math.round(now.average_wait))}
      >
        {now.average_wait === null ? t.noWait : t.waitHint}
      </Stat>
    </dl>
  )
}

function Occupancy({ resources }: { resources: Report['resources'] }) {
  const [all, setAll] = useState(false)
  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {(all ? resources : resources.slice(0, SHOWN)).map((resource) => (
          <li
            key={resource.id}
            className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
          >
            <span className="text-sm font-medium break-words">{resourceLabel(resource)}</span>
            {resource.available_minutes === null ? (
              <span className="text-muted text-sm">{texts.common.inactive}</span>
            ) : (
              <Meter value={resource.occupancy} />
            )}
          </li>
        ))}
      </ul>
      {resources.length > SHOWN && (
        <span className="print:hidden">
          <Button variant="ghost" onClick={() => setAll(!all)}>
            {all ? texts.charts.fewer : texts.charts.all(resources.length)}
          </Button>
        </span>
      )}
    </div>
  )
}

function Charts({ report, range }: { report: Report; range: Range }) {
  const { days, calendars, resources, hours, current } = report
  if (current.totals.total === 0) {
    return (
      <Panel>
        <Empty icon="chart">{t.empty}</Empty>
      </Panel>
    )
  }
  const buckets = bucketsOf(days, range)
  const week = weekHours(hours)
  const counts = (item: Report['days'][number] | Report['resources'][number]) =>
    SERIES.map(({ key }) => item[key as 'completed'])
  return (
    <>
      <ChartSection
        title={t.byDay[groupingFor(range)]}
        table={{
          columns: [texts.slots.date, ...SERIES.map(({ label }) => label), t.total],
          rows: buckets.map(({ title, values }) => {
            const numbers = SERIES.map(({ key }) => values[key as 'completed'])
            return [title, ...numbers, numbers.reduce((sum, value) => sum + value, 0)]
          }),
        }}
      >
        <StackedColumns
          label={t.byDay[groupingFor(range)]}
          series={SERIES}
          columns={buckets}
          totalLabel={t.total}
        />
      </ChartSection>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <ChartSection
          title={t.byResource}
          hint={t.byResourceHint}
          table={{
            columns: [
              texts.slots.resource,
              ...SERIES.map(({ label }) => label),
              t.hours,
              t.occupancy,
            ],
            rows: resources.map((resource) => [
              resourceLabel(resource),
              ...counts(resource),
              formatNumber(Math.round(resource.booked_minutes / 60)),
              formatRate(resource.occupancy),
            ]),
          }}
        >
          <Occupancy resources={resources} />
        </ChartSection>
        <Section title={t.byHour} hint={t.byHourHint} className="break-inside-avoid">
          <Heatmap
            caption={t.byHour}
            hours={week.hours}
            rows={week.values.map((values, index) => ({ label: texts.weekdays[index]!, values }))}
            describe={(day, hour, total) => `${day}, ${hour}:00: ${texts.display.count(total)}`}
          />
        </Section>
      </div>
      <Section title={t.byCalendar} className="break-inside-avoid">
        <DataTable
          caption={t.byCalendar}
          columns={[
            texts.slots.calendar,
            texts.bookings.title,
            t.completed,
            t.noShow,
            t.cancelled,
            t.unclosed,
            t.wait,
          ]}
          rows={calendars.map((calendar) => [
            calendar.name,
            formatNumber(calendar.total),
            formatNumber(calendar.completed),
            formatRate(calendar.no_show_rate),
            formatRate(calendar.cancel_rate),
            formatNumber(calendar.unclosed),
            calendar.average_wait === null ? NO_DATA : t.minutes(Math.round(calendar.average_wait)),
          ])}
        />
      </Section>
    </>
  )
}

/** «Del 12 oct al 10 nov 2026»; el primer año solo si es otro. */
function rangeText({ from, to }: Range) {
  const year = to.slice(0, 4)
  const first = from.startsWith(year) ? '' : ` ${from.slice(0, 4)}`
  return t.range(formatDate(from) + first, `${formatDate(to)} ${year}`)
}

/** Indicadores de un período y su exportación (RF-30). */
export function ReportsPage({ me }: { me: Me }) {
  const [params, setParams] = useSearchParams()
  const calendars = useCalendars()
  const resources = useResources()
  const custom = params.has('desde') || params.has('hasta')
  const preset = PRESETS.find((item) => item === params.get('periodo')) ?? DEFAULT
  const standard = presetRange(preset, today(me.company.timezone))
  const search: ReportSearch = {
    from: custom ? (params.get('desde') ?? '') : standard.from,
    to: custom ? (params.get('hasta') ?? '') : standard.to,
    calendarId: params.get('calendario') ?? '',
    resourceId: params.get('recurso') ?? '',
  }
  const { from, to, calendarId, resourceId } = search
  const length = from && to ? daysBetween(from, to) + 1 : null
  const valid = length !== null && length >= 1 && length <= MAX_DAYS
  const report = useReport(search, valid)
  const save = useExport(search)

  function change(values: Record<string, string>) {
    const next = new URLSearchParams(params)
    for (const [name, value] of Object.entries(values)) {
      if (value || name === 'desde' || name === 'hasta') next.set(name, value)
      else next.delete(name)
    }
    save.reset()
    setParams(next, { replace: true })
  }
  function choosePeriod(value: string) {
    if (value === CUSTOM) return change({ periodo: '', desde: from, hasta: to })
    const next = new URLSearchParams(params)
    next.delete('desde')
    next.delete('hasta')
    next.set('periodo', value)
    save.reset()
    setParams(next, { replace: true })
  }

  const calendar = calendars.data?.find(({ id }) => id === calendarId)
  const resource = resources.data?.find(({ id }) => id === resourceId)
  const options = resources.data?.filter(
    ({ id }) => !calendar || calendar.resource_ids.includes(id),
  )
  const exporting = (format: typeof save.variables) => save.isPending && save.variables === format
  return (
    <Page
      title={t.title}
      intro={valid ? rangeText(search) : t.intro}
      width="full"
      plain
      actions={
        <>
          <span className="max-sm:hidden">
            <Button variant="secondary" icon="print" onClick={() => window.print()}>
              {t.print}
            </Button>
          </span>
          <Button
            variant="secondary"
            icon={exporting('bookings.csv') ? undefined : 'download'}
            disabled={!valid}
            aria-disabled={save.isPending}
            onClick={() => !save.isPending && save.mutate('bookings.csv')}
          >
            {exporting('bookings.csv') ? t.preparing : t.csv}
          </Button>
          <Button
            icon={exporting('report.xlsx') ? undefined : 'download'}
            disabled={!valid}
            aria-disabled={save.isPending}
            onClick={() => !save.isPending && save.mutate('report.xlsx')}
          >
            {exporting('report.xlsx') ? t.preparing : t.excel}
          </Button>
        </>
      }
    >
      {/* En papel los filtros no se ven: la hoja dice de quién es y qué incluye. */}
      <p className="hidden font-medium print:block">
        {[
          me.company.name,
          calendar?.name ?? texts.agenda.allCalendars,
          resource ? resourceLabel(resource) : texts.agenda.allResources,
        ].join(' · ')}
      </p>
      <RequestError error={save.error} />
      <Panel className="p-4 print:hidden">
        <div className="grid items-start gap-3 sm:grid-cols-2 lg:flex lg:[&>*]:flex-1">
          <Select
            id="period"
            label={t.period}
            value={custom ? CUSTOM : preset}
            onChange={({ target }) => choosePeriod(target.value)}
          >
            {PRESETS.map((item) => (
              <option key={item} value={item}>
                {t.presets[item]}
              </option>
            ))}
            <option value={CUSTOM}>{t.custom}</option>
          </Select>
          {custom && (
            <>
              <Field
                id="from"
                type="date"
                label={texts.bookings.from}
                value={from}
                onChange={({ target }) => change({ desde: target.value, hasta: to })}
              />
              <Field
                id="to"
                type="date"
                label={texts.bookings.to}
                value={to}
                onChange={({ target }) => change({ desde: from, hasta: target.value })}
              />
            </>
          )}
          <Select
            id="calendar"
            label={texts.slots.calendar}
            value={calendarId}
            onChange={({ target }) => change({ calendario: target.value, recurso: '' })}
          >
            <option value="">{texts.agenda.allCalendars}</option>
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
            onChange={({ target }) => change({ recurso: target.value })}
          >
            <option value="">{texts.agenda.allResources}</option>
            {options?.map((resource) => (
              <option key={resource.id} value={resource.id}>
                {resourceLabel(resource)}
              </option>
            ))}
          </Select>
        </div>
      </Panel>
      {length !== null && !valid && <ErrorMessage>{texts.bookings.range(MAX_DAYS)}</ErrorMessage>}
      {valid && <QueryStatus query={report} skeleton />}
      {valid && report.data && (
        // Al cambiar un filtro se ve lo anterior, atenuado, hasta que llega lo nuevo.
        <div
          aria-busy={report.isPlaceholderData}
          className={`space-y-5 transition-opacity ${report.isPlaceholderData ? 'opacity-50' : ''}`}
        >
          <Summary current={report.data.current} previous={report.data.previous} />
          <Charts
            report={report.data}
            range={{ from: report.data.current.first, to: report.data.current.last }}
          />
          <p className="text-muted text-sm">{t.notes}</p>
        </div>
      )}
    </Page>
  )
}
