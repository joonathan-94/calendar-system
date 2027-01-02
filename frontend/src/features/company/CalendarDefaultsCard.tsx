import type { FormEvent } from 'react'

import type { CalendarDefaults, Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Button, Checkbox, Field, QueryStatus, RequestError, Saved } from '../../shared/ui/controls'
import { Section } from '../../shared/ui/layout'
import { useCalendarDefaults, useSaveCalendarDefaults } from '../catalog/defaults'

const t = texts.calendarDefaults
const c = texts.calendars

function DefaultsForm({ me, values }: { me: Me; values: CalendarDefaults }) {
  const save = useSaveCalendarDefaults(me)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    const data = new FormData(event.currentTarget)
    const number = (name: string) => Number(data.get(name))
    save.mutate({
      block_minutes: number('block_minutes'),
      buffer_minutes: number('buffer_minutes'),
      max_blocks: number('max_blocks'),
      change_window_minutes: Math.round(number('change_window') * 60),
      min_notice_minutes: Math.round(number('min_notice') * 60),
      max_advance_days: number('max_advance_days'),
      allow_no_show: data.has('allow_no_show'),
      day_flow_enabled: data.has('day_flow_enabled'),
      show_subject_on_display: data.has('show_subject_on_display'),
    })
  }

  const numbers = [
    ['block_minutes', c.block, values.block_minutes, 5, 480, 5],
    ['max_blocks', c.maxBlocks, values.max_blocks, 1, 12, 1],
    ['buffer_minutes', c.buffer, values.buffer_minutes, 0, 240, 5],
    ['max_advance_days', c.maxAdvance, values.max_advance_days, 1, 730, 1],
    ['change_window', c.changeWindow, values.change_window_minutes / 60, 0, 8760, 'any'],
    ['min_notice', c.minNotice, values.min_notice_minutes / 60, 0, 8760, 'any'],
  ] as const

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {numbers.map(([name, label, value, min, max, step]) => (
          <Field
            key={name}
            id={`default_${name}`}
            name={name}
            type="number"
            label={label}
            defaultValue={value}
            min={min}
            max={max}
            step={step}
          />
        ))}
      </div>
      <div>
        <Checkbox
          name="day_flow_enabled"
          defaultChecked={values.day_flow_enabled}
          label={c.dayFlow}
        />
        <Checkbox name="allow_no_show" defaultChecked={values.allow_no_show} label={c.noShow} />
        <Checkbox
          name="show_subject_on_display"
          defaultChecked={values.show_subject_on_display}
          label={c.showSubject}
        />
      </div>
      <RequestError error={save.error} />
      <Saved message={save.isSuccess && t.saved} />
      <Button type="submit" aria-disabled={save.isPending}>
        {save.isPending ? texts.common.saving : t.submit}
      </Button>
    </form>
  )
}

export function CalendarDefaultsCard({ me }: { me: Me }) {
  const defaults = useCalendarDefaults()
  return (
    <Section title={t.title} hint={t.hint}>
      <QueryStatus query={defaults} />
      {defaults.data && <DefaultsForm me={me} values={defaults.data} />}
    </Section>
  )
}
