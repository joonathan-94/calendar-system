import { useState, type FormEvent } from 'react'

import type { Me, Resource, WeeklyWindow } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Button, Card, ErrorMessage, QueryStatus, RequestError } from '../../shared/ui/controls'
import { AffectedNotice } from '../bookings/AffectedNotice'
import { resourceLabel, useAvailability, useSaveAvailability } from './catalog'
import {
  copyMonday,
  newSpan,
  toWeek,
  toWindows,
  weekProblem,
  type Span,
  type Week,
  type WeekProblem,
} from './schedule'

const t = texts.schedule

function DayFields({
  day,
  spans,
  onChange,
}: {
  day: string
  spans: Span[]
  onChange: (spans: Span[]) => void
}) {
  const time = (span: Span, edge: 'start' | 'end', position: number) => (
    <label className="text-sm">
      {t[edge]}
      <input
        type="time"
        required
        value={span[edge]}
        aria-label={`${t[edge]}, ${day}, ${position}`}
        onChange={({ target }) =>
          onChange(
            spans.map((item) => (item.id === span.id ? { ...item, [edge]: target.value } : item)),
          )
        }
        className="border-control bg-surface focus-visible:outline-accent mt-1 block min-h-11 rounded-lg border px-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2"
      />
    </label>
  )
  return (
    <div className="space-y-3">
      {spans.length === 0 && <p className="text-muted">{t.closed}</p>}
      {spans.map((span, index) => (
        <div key={span.id} className="flex flex-wrap items-end gap-3">
          {time(span, 'start', index + 1)}
          {time(span, 'end', index + 1)}
          <Button
            variant="secondary"
            aria-label={`${t.remove}, ${day}, ${index + 1}`}
            onClick={() => onChange(spans.filter((item) => item.id !== span.id))}
          >
            {texts.branding.remove}
          </Button>
        </div>
      ))}
      <Button
        variant="secondary"
        aria-label={`${t.add}, ${day}`}
        onClick={() =>
          onChange([...spans, spans.length === 0 ? newSpan('09:00', '18:00') : newSpan()])
        }
      >
        {t.add}
      </Button>
    </div>
  )
}

function WeekForm({
  me,
  resource,
  windows,
  onClose,
}: {
  me: Me
  resource: Resource
  windows: WeeklyWindow[]
  onClose: () => void
}) {
  const save = useSaveAvailability(me, resource.id)
  const [week, setWeek] = useState<Week>(() => toWeek(windows))
  const [problem, setProblem] = useState<WeekProblem | null>(null)

  function change(next: Week) {
    setWeek(next)
    setProblem(null)
    save.reset()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    const next = toWindows(week)
    const found = weekProblem(next)
    setProblem(found)
    if (!found) save.mutate(next)
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      {week.map((spans, day) => (
        <fieldset key={day} className="border-line border-t pt-4">
          <legend className="float-left mb-3 w-full font-semibold">{texts.weekdays[day]}</legend>
          <div className="clear-both space-y-3">
            <DayFields
              day={texts.weekdays[day]!}
              spans={spans}
              onChange={(next) =>
                change(week.map((item, position) => (position === day ? next : item)))
              }
            />
            {problem?.day === day && <ErrorMessage>{t[problem.kind]}</ErrorMessage>}
            {day === 0 && spans.length > 0 && (
              <Button variant="secondary" onClick={() => change(copyMonday(week))}>
                {t.copy}
              </Button>
            )}
          </div>
        </fieldset>
      ))}
      <RequestError error={save.error} />
      <p role="status" className="text-ok">
        {save.isSuccess ? texts.common.saved : ''}
      </p>
      <AffectedNotice
        message={!!save.data?.affected && texts.affected.caused(save.data.affected)}
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" aria-disabled={save.isPending}>
          {save.isPending ? texts.common.saving : t.save}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          {texts.common.back}
        </Button>
      </div>
    </form>
  )
}

export function ScheduleEditor({
  me,
  resource,
  onClose,
}: {
  me: Me
  resource: Resource
  onClose: () => void
}) {
  const availability = useAvailability(resource.id)
  return (
    <Card title={t.title(resourceLabel(resource))} focusTitle>
      <div className="space-y-4">
        <p>{t.intro}</p>
        <p className="text-muted text-sm">{t.timezone(resource.timezone ?? me.company.timezone)}</p>
        <QueryStatus query={availability} />
        {availability.data ? (
          <WeekForm
            me={me}
            resource={resource}
            windows={availability.data.windows}
            onClose={onClose}
          />
        ) : (
          <Button variant="secondary" onClick={onClose}>
            {texts.common.back}
          </Button>
        )}
      </div>
    </Card>
  )
}
