import type { Calendar, Me, Resource, Slot } from '../../shared/api/client'
import { formatDay, formatTimes, today } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { Button, Field, QueryStatus, Select } from '../../shared/ui/controls'
import { resourceLabel } from '../catalog/catalog'
import { useSlots, type SlotSearch } from './slots'

const t = texts.slots

type ListProps = {
  me: Me
  search: SlotSearch
  resources: Resource[]
  onPick: (slot: Slot) => void
}

function SlotList({ me, search, day, resources, onPick }: ListProps & { day?: string }) {
  const slots = useSlots(search, day)
  if (day === '') return null
  if (!slots.data) return <QueryStatus query={slots} />
  if (slots.data.length === 0) return <p>{day === undefined ? t.noNext : t.noDay}</p>
  return (
    <ul className="border-line border-b">
      {slots.data.map((slot) => {
        const { resource_id, timezone, start_at, end_at } = slot
        const resource = resources.find(({ id }) => id === resource_id)
        const name = resource ? resourceLabel(resource) : ''
        const date = formatDay(start_at.slice(0, 10))
        const times = formatTimes(start_at, end_at, timezone)
        const details = [
          name,
          // Solo se aclara cuando no es la hora de la empresa.
          timezone !== me.company.timezone && t.timezone(timezone),
          Date.parse(start_at) <= slots.dataUpdatedAt && t.ongoing,
        ].filter(Boolean)
        return (
          <li
            key={`${resource_id} ${start_at}`}
            className="border-line flex items-center justify-between gap-3 border-t py-3"
          >
            <div className="min-w-0">
              <p className="font-medium">{day === undefined ? `${date}, ${times}` : times}</p>
              <p className="text-muted text-sm break-words">{details.join(' · ')}</p>
            </div>
            <Button
              variant="secondary"
              aria-label={`${t.choose} ${date}, ${times}, ${name}`}
              onClick={() => onPick(slot)}
            >
              {t.choose}
            </Button>
          </li>
        )
      })}
    </ul>
  )
}

export function startSearch(
  me: Me,
  calendarId: string,
  { day, resourceId = '' }: { day?: string | null; resourceId?: string } = {},
): SlotSearch {
  return { calendarId, resourceId, blocks: 1, day: day ?? today(me.company.timezone) }
}

/** Busca un cupo. La búsqueda la guarda quien lo usa, para conservarla al volver. */
export function SlotFinder({
  calendars,
  search,
  onSearch,
  ...list
}: ListProps & { calendars: Calendar[]; onSearch: (search: SlotSearch) => void }) {
  const calendar = calendars.find(({ id }) => id === search.calendarId)
  const options = list.resources.filter(
    ({ id, is_active }) => is_active && calendar?.resource_ids.includes(id),
  )
  return (
    <div className="space-y-6">
      <div className="max-w-sm space-y-4">
        {calendars.length > 1 && (
          <Select
            id="calendar"
            label={t.calendar}
            value={search.calendarId}
            onChange={({ target }) =>
              onSearch({ ...search, calendarId: target.value, resourceId: '', blocks: 1 })
            }
          >
            {calendars.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        )}
        {options.length > 1 && (
          <Select
            id="resource"
            label={t.resource}
            value={search.resourceId}
            onChange={({ target }) => onSearch({ ...search, resourceId: target.value })}
          >
            <option value="">{t.any}</option>
            {options.map((resource) => (
              <option key={resource.id} value={resource.id}>
                {resourceLabel(resource)}
              </option>
            ))}
          </Select>
        )}
        {calendar && calendar.max_blocks > 1 && (
          <Select
            id="duration"
            label={t.duration}
            value={search.blocks}
            onChange={({ target }) => onSearch({ ...search, blocks: Number(target.value) })}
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
        <SlotList {...list} search={search} />
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">{t.day}</h2>
        <div className="max-w-sm">
          <Field
            id="day"
            type="date"
            label={t.date}
            value={search.day}
            min={today(list.me.company.timezone)}
            onChange={({ target }) => onSearch({ ...search, day: target.value })}
          />
        </div>
        <SlotList {...list} search={search} day={search.day} />
      </section>
    </div>
  )
}
