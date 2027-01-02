import { useState } from 'react'

import type { Calendar, Me, Resource } from '../../shared/api/client'
import { formatDay, formatTimes, today } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { Card, Field, QueryStatus, Select } from '../../shared/ui/controls'
import { resourceLabel, useCalendars, useResources } from '../catalog/catalog'
import { useSlots, type SlotSearch } from './slots'

const t = texts.slots

function SlotList({
  me,
  search,
  day,
  resources,
}: {
  me: Me
  search: SlotSearch
  day?: string
  resources: Resource[]
}) {
  const slots = useSlots(search, day)
  if (day === '') return null
  if (!slots.data) return <QueryStatus query={slots} />
  if (slots.data.length === 0) return <p>{day === undefined ? t.noNext : t.noDay}</p>
  return (
    <ul className="border-line border-b">
      {slots.data.map(({ resource_id, timezone, start_at, end_at }) => {
        const resource = resources.find(({ id }) => id === resource_id)
        const details = [
          resource && resourceLabel(resource),
          // Solo se aclara cuando no es la hora de la empresa.
          timezone !== me.company.timezone && t.timezone(timezone),
          Date.parse(start_at) <= slots.dataUpdatedAt && t.ongoing,
        ].filter(Boolean)
        return (
          <li key={`${resource_id} ${start_at}`} className="border-line border-t py-3">
            <p className="font-medium">
              {day === undefined && `${formatDay(start_at.slice(0, 10))}, `}
              {formatTimes(start_at, end_at, timezone)}
            </p>
            <p className="text-muted text-sm break-words">{details.join(' · ')}</p>
          </li>
        )
      })}
    </ul>
  )
}

function SlotFinder({
  me,
  calendars,
  resources,
}: {
  me: Me
  calendars: Calendar[]
  resources: Resource[]
}) {
  const [calendarId, setCalendarId] = useState(calendars[0]!.id)
  const [resourceId, setResourceId] = useState('')
  const [blocks, setBlocks] = useState(1)
  const [day, setDay] = useState(() => today(me.company.timezone))
  const calendar = calendars.find(({ id }) => id === calendarId) ?? calendars[0]!
  const options = resources.filter(
    ({ id, is_active }) => is_active && calendar.resource_ids.includes(id),
  )
  const search = { calendarId: calendar.id, resourceId, blocks }
  const list = { me, search, resources }

  return (
    <div className="space-y-6">
      <div className="max-w-sm space-y-4">
        <Select
          id="calendar"
          label={t.calendar}
          value={calendar.id}
          onChange={({ target }) => {
            setCalendarId(target.value)
            setResourceId('')
            setBlocks(1)
          }}
        >
          {calendars.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
        {options.length > 1 && (
          <Select
            id="resource"
            label={t.resource}
            value={resourceId}
            onChange={({ target }) => setResourceId(target.value)}
          >
            <option value="">{t.any}</option>
            {options.map((resource) => (
              <option key={resource.id} value={resource.id}>
                {resourceLabel(resource)}
              </option>
            ))}
          </Select>
        )}
        {calendar.max_blocks > 1 && (
          <Select
            id="duration"
            label={t.duration}
            value={blocks}
            onChange={({ target }) => setBlocks(Number(target.value))}
          >
            {Array.from({ length: calendar.max_blocks }, (_, index) => (
              <option key={index} value={index + 1}>
                {t.minutes((index + 1) * calendar.block_minutes)}
              </option>
            ))}
          </Select>
        )}
      </div>
      <section className="space-y-3">
        <h2 className="font-semibold">{t.next}</h2>
        <SlotList {...list} />
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">{t.day}</h2>
        <div className="max-w-sm">
          <Field
            id="day"
            type="date"
            label={t.date}
            value={day}
            min={today(me.company.timezone)}
            onChange={({ target }) => setDay(target.value)}
          />
        </div>
        <SlotList {...list} day={day} />
      </section>
    </div>
  )
}

export function SlotsPage({ me }: { me: Me }) {
  const calendars = useCalendars()
  const resources = useResources()
  const active = calendars.data?.filter(({ is_active }) => is_active)
  return (
    <Card title={t.title}>
      <div className="space-y-4">
        <p className="text-muted">{t.intro}</p>
        <QueryStatus query={calendars} />
        {active && <QueryStatus query={resources} />}
        {active?.length === 0 && <p>{t.empty}</p>}
        {active && active.length > 0 && resources.data && (
          <SlotFinder me={me} calendars={active} resources={resources.data} />
        )}
      </div>
    </Card>
  )
}
