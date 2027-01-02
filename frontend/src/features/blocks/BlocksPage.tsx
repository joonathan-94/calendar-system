import { useState, type FormEvent } from 'react'

import type { AvailabilityBlock, Me } from '../../shared/api/client'
import { formatDay, today } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import {
  Button,
  Card,
  Checkbox,
  ErrorMessage,
  Field,
  QueryStatus,
  RequestError,
} from '../../shared/ui/controls'
import { AffectedNotice } from '../bookings/AffectedNotice'
import { ItemList } from '../catalog/ItemList'
import { resourceLabel, useResources } from '../catalog/catalog'
import { toMinutes, toTime } from '../catalog/schedule'
import { useBlocks, useCreateBlock, useDeleteBlock } from './blocks'

const t = texts.blocks
const DAY_MINUTES = 1440
type Problem = 'noResource' | 'days' | 'order'

function when({ starts_on, ends_on, start_minute, end_minute }: AvailabilityBlock): string {
  const days =
    starts_on === ends_on ? formatDay(starts_on) : `${formatDay(starts_on)} – ${formatDay(ends_on)}`
  if (start_minute === null || end_minute === null) return days
  return `${days}, ${toTime(start_minute)} – ${toTime(end_minute)}`
}

function BlockForm({
  me,
  onCreated,
  onClose,
}: {
  me: Me
  onCreated: (affected: number) => void
  onClose: () => void
}) {
  const create = useCreateBlock(me)
  const resources = useResources()
  const [company, setCompany] = useState(true)
  const [allDay, setAllDay] = useState(true)
  const [from, setFrom] = useState(() => today(me.company.timezone))
  const [to, setTo] = useState(from)
  const [problem, setProblem] = useState<Problem | null>(null)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (create.isPending) return
    const data = new FormData(event.currentTarget)
    const ids = data.getAll('resource_ids').map(String)
    const start = allDay ? null : toMinutes(String(data.get('start')))
    const end = allDay ? null : toMinutes(String(data.get('end'))) || DAY_MINUTES
    const found: Problem | null =
      !company && ids.length === 0
        ? 'noResource'
        : to < from
          ? 'days'
          : start !== null && end !== null && end <= start
            ? 'order'
            : null
    setProblem(found)
    if (found) return
    create.mutate(
      {
        resource_ids: company ? null : ids,
        starts_on: from,
        ends_on: to,
        start_minute: start,
        end_minute: end,
        reason: String(data.get('reason')).trim() || null,
      },
      { onSuccess: ({ affected }) => onCreated(affected) },
    )
  }

  const scope = (value: boolean, label: string) => (
    <label className="flex min-h-11 items-center gap-3">
      <input
        type="radio"
        name="scope"
        checked={company === value}
        onChange={() => setCompany(value)}
        className="accent-accent size-5 shrink-0"
      />
      {label}
    </label>
  )
  return (
    <Card title={t.create} focusTitle>
      <form onSubmit={submit} className="max-w-sm space-y-4">
        <fieldset>
          <legend className="font-medium">{t.scope}</legend>
          {scope(true, t.company)}
          {scope(false, t.some)}
        </fieldset>
        {!company && (
          <fieldset>
            <legend className="font-medium">{t.resources}</legend>
            <QueryStatus query={resources} />
            {resources.data?.length === 0 && <p>{texts.resources.empty}</p>}
            {resources.data
              ?.filter((resource) => resource.is_active)
              .map((resource) => (
                <Checkbox
                  key={resource.id}
                  name="resource_ids"
                  value={resource.id}
                  label={resourceLabel(resource)}
                />
              ))}
          </fieldset>
        )}
        <Field
          id="from"
          type="date"
          label={t.from}
          value={from}
          onChange={({ target }) => {
            setFrom(target.value)
            // Lo habitual es un solo día: el término acompaña al inicio.
            if (to === from || to < target.value) setTo(target.value)
          }}
        />
        <Field
          id="to"
          type="date"
          label={t.to}
          hint={t.toHint}
          value={to}
          onChange={({ target }) => setTo(target.value)}
        />
        <Checkbox
          label={t.allDay}
          checked={allDay}
          onChange={({ target }) => setAllDay(target.checked)}
        />
        {!allDay && (
          <>
            <Field id="start" name="start" type="time" label={t.start} />
            <Field id="end" name="end" type="time" label={t.end} hint={t.hoursHint} />
          </>
        )}
        <Field
          id="reason"
          name="reason"
          label={t.reason}
          hint={t.reasonHint}
          required={false}
          maxLength={160}
          autoComplete="off"
        />
        {problem && <ErrorMessage>{t[problem]}</ErrorMessage>}
        <RequestError error={create.error} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" aria-disabled={create.isPending}>
            {create.isPending ? texts.common.saving : t.createSubmit}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {texts.common.cancel}
          </Button>
        </div>
      </form>
    </Card>
  )
}

export function BlocksPage({ me }: { me: Me }) {
  const blocks = useBlocks(me)
  const resources = useResources()
  const remove = useDeleteBlock(me)
  const [creating, setCreating] = useState(false)
  const [confirming, setConfirming] = useState<string | null>(null)

  const [affected, setAffected] = useState(0)

  if (creating) {
    const created = (count: number) => {
      setAffected(count)
      setCreating(false)
    }
    return <BlockForm me={me} onCreated={created} onClose={() => setCreating(false)} />
  }

  const target = ({ resource_id }: AvailabilityBlock) => {
    if (resource_id === null) return t.company
    const resource = resources.data?.find(({ id }) => id === resource_id)
    return resource ? resourceLabel(resource) : t.unknown
  }
  return (
    <Card title={t.title}>
      <div className="space-y-4">
        <p className="text-muted">{t.intro}</p>
        <Button onClick={() => setCreating(true)}>{t.create}</Button>
        <AffectedNotice message={affected > 0 && texts.affected.caused(affected)} />
        <RequestError error={remove.error} />
        <QueryStatus query={blocks} />
        {blocks.data && (
          <ItemList
            items={blocks.data}
            empty={t.empty}
            render={(block) => (
              <>
                <div className="min-w-0 flex-1 basis-52">
                  <p className="font-medium break-words">{when(block)}</p>
                  <p className="text-muted text-sm break-words">
                    {[target(block), block.reason].filter(Boolean).join(' · ')}
                  </p>
                </div>
                {confirming === block.id ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <p role="status">{t.removeConfirm}</p>
                    <Button
                      autoFocus
                      onClick={() => {
                        remove.mutate(block.id)
                        setAffected(0)
                        setConfirming(null)
                      }}
                    >
                      {t.removeSubmit}
                    </Button>
                    <Button variant="secondary" onClick={() => setConfirming(null)}>
                      {texts.common.cancel}
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="secondary"
                    aria-label={`${t.remove}: ${target(block)}, ${when(block)}`}
                    onClick={() => setConfirming(block.id)}
                  >
                    {t.remove}
                  </Button>
                )}
              </>
            )}
          />
        )}
      </div>
    </Card>
  )
}
