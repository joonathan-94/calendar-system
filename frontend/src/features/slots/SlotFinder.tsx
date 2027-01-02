import type { Calendar, Me, Resource, Slot } from '../../shared/api/client'
import { addDays, formatDay, formatTimes, today } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { Field, QueryStatus, Select } from '../../shared/ui/controls'
import { DayStrip } from '../../shared/ui/DayStrip'
import { resourceLabel } from '../catalog/catalog'
import { useSlots, type SlotSearch } from './slots'

const t = texts.slots
/** Días que se ofrecen de un toque; para más adelante está el campo de fecha. */
const STRIP_DAYS = 14

type ListProps = {
  me: Me
  search: SlotSearch
  resources: Resource[]
  onPick: (slot: Slot) => void
}

const LOOK =
  'pressable border-edge bg-surface shadow-card hover:border-accent hover:bg-accent-soft focus-visible:outline-accent rounded-[10px] border focus-visible:outline-2 focus-visible:outline-offset-2'

/** Los próximos cupos, con su fecha; o los de un día, por recurso. Se elige de un toque. */
function SlotList({ me, search, day, resources, onPick }: ListProps & { day?: string }) {
  const slots = useSlots(search, day)
  if (day === '') return null
  if (!slots.data) return <QueryStatus query={slots} skeleton />
  if (slots.data.length === 0) {
    return <p className="text-muted">{day === undefined ? t.noNext : t.noDay}</p>
  }

  function option(slot: Slot) {
    const { resource_id, timezone, start_at, end_at } = slot
    const resource = resources.find(({ id }) => id === resource_id)
    const name = resource ? resourceLabel(resource) : ''
    const date = formatDay(start_at.slice(0, 10))
    const times = formatTimes(start_at, end_at, timezone)
    const ongoing = Date.parse(start_at) <= slots.dataUpdatedAt && t.ongoing
    // Solo se aclara cuando no es la hora de la empresa.
    const zone = timezone !== me.company.timezone && t.timezone(timezone)
    const details = [name, zone, ongoing].filter(Boolean)
    return (
      <li key={`${resource_id} ${start_at}`}>
        <button
          type="button"
          onClick={() => onPick(slot)}
          className={`${LOOK} flex h-full w-full flex-col ${day === undefined ? 'px-4 py-3 text-left' : 'min-h-11 items-center justify-center px-2 py-1.5'}`}
        >
          <span className="sr-only">{t.choose}</span>{' '}
          <span
            className={
              day === undefined ? 'text-muted block text-sm first-letter:uppercase' : 'sr-only'
            }
          >
            {date}
          </span>
          <span className="sr-only">, </span>
          <span className="block font-semibold">{times}</span>
          <span className="sr-only">, </span>
          <span className={day === undefined ? 'text-muted block text-sm break-words' : 'sr-only'}>
            {details.join(' · ')}
          </span>
          {day !== undefined && ongoing && (
            <span aria-hidden="true" className="text-muted block text-xs">
              {ongoing}
            </span>
          )}
        </button>
      </li>
    )
  }

  if (day === undefined) {
    return (
      <ul className="stagger grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {slots.data.map(option)}
      </ul>
    )
  }
  const groups = new Map<string, Slot[]>()
  for (const slot of slots.data) {
    groups.set(slot.resource_id, [...(groups.get(slot.resource_id) ?? []), slot])
  }
  return (
    <div className="fade-in space-y-5">
      {[...groups].map(([id, items]) => {
        const resource = resources.find((item) => item.id === id)
        const { timezone } = items[0]!
        return (
          <section key={id} className="border-line space-y-2.5 rounded-xl border p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h3 className="text-sm font-semibold break-words">
                {resource && resourceLabel(resource)}
                {timezone !== me.company.timezone && (
                  <span className="text-muted font-normal"> · {t.timezone(timezone)}</span>
                )}
              </h3>
              <p className="text-muted text-xs">{t.count(items.length)}</p>
            </div>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2">
              {items.map(option)}
            </ul>
          </section>
        )
      })}
    </div>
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
  const first = today(list.me.company.timezone)
  const start = search.day >= addDays(first, STRIP_DAYS) ? search.day : first
  const days = Array.from({ length: STRIP_DAYS }, (_, index) => addDays(start, index))
  return (
    <div className="space-y-6">
      <div className="grid gap-4 empty:hidden sm:grid-cols-2 lg:grid-cols-3">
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
        <h2 className="font-bold">{t.next}</h2>
        <SlotList {...list} search={search} />
      </section>
      <section className="space-y-3">
        <h2 className="font-bold">{t.day}</h2>
        <DayStrip
          label={t.nextDays}
          days={days}
          selected={search.day}
          today={first}
          onSelect={(day) => onSearch({ ...search, day })}
        />
        <div className="max-w-60">
          <Field
            id="day"
            type="date"
            label={t.date}
            value={search.day}
            min={first}
            onChange={({ target }) => onSearch({ ...search, day: target.value })}
          />
        </div>
        <SlotList {...list} search={search} day={search.day} />
      </section>
    </div>
  )
}
