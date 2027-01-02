import { useState, type FormEvent, type ReactNode } from 'react'

import type { Calendar, CalendarColor, Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Button, Card, Checkbox, Field, QueryStatus, RequestError } from '../../shared/ui/controls'
import { resourceLabel, useResources, useSaveCalendar, type CalendarValues } from './catalog'

const t = texts.calendars
const COLORS = Object.keys(texts.colors) as CalendarColor[]
const MAX_STEP = 480

const INITIAL: CalendarValues = {
  name: '',
  description: null,
  subject_label: null,
  color: 'blue',
  block_minutes: 30,
  slot_step_minutes: 30,
  buffer_minutes: 0,
  max_blocks: 1,
  change_window_minutes: 1440,
  min_notice_minutes: 0,
  max_advance_days: 90,
  allow_no_show: true,
  day_flow_enabled: true,
  show_subject_on_display: false,
  is_active: true,
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="border-line space-y-4 border-t pt-4">
      <legend className="float-left mb-4 w-full font-semibold">{title}</legend>
      <div className="clear-both space-y-4">{children}</div>
    </fieldset>
  )
}

function readForm(form: HTMLFormElement): CalendarValues {
  const data = new FormData(form)
  const text = (name: string) => String(data.get(name) ?? '').trim()
  const number = (name: string) => Number(data.get(name))
  const minutesFromHours = (name: string) => Math.round(number(name) * 60)
  return {
    name: text('name'),
    description: text('description') || null,
    subject_label: text('subject_label') || null,
    color: text('color') as CalendarColor,
    block_minutes: number('block_minutes'),
    slot_step_minutes: number('slot_step_minutes'),
    buffer_minutes: number('buffer_minutes'),
    max_blocks: number('max_blocks'),
    change_window_minutes: minutesFromHours('change_window'),
    min_notice_minutes: minutesFromHours('min_notice'),
    max_advance_days: number('max_advance_days'),
    allow_no_show: data.has('allow_no_show'),
    day_flow_enabled: data.has('day_flow_enabled'),
    show_subject_on_display: data.has('show_subject_on_display'),
    is_active: data.has('is_active'),
  }
}

/** Bloque, margen y paso: el paso sugerido es la suma hasta que se escribe a mano (docs/07). */
function TimeFields({ values }: { values: CalendarValues }) {
  const [block, setBlock] = useState(String(values.block_minutes))
  const [buffer, setBuffer] = useState(String(values.buffer_minutes))
  const suggested = (a: string, b: string) => String(Math.min(Number(a) + Number(b), MAX_STEP))
  const [step, setStep] = useState(String(values.slot_step_minutes))
  const [follows, setFollows] = useState(
    step === suggested(String(values.block_minutes), String(values.buffer_minutes)),
  )
  const minutes = { type: 'number', inputMode: 'numeric', step: 5 } as const

  return (
    <>
      <Field
        {...minutes}
        id="block_minutes"
        name="block_minutes"
        label={t.block}
        hint={t.blockHint}
        min={5}
        max={MAX_STEP}
        value={block}
        onChange={({ target }) => {
          setBlock(target.value)
          if (follows) setStep(suggested(target.value, buffer))
        }}
      />
      <Field
        id="max_blocks"
        name="max_blocks"
        type="number"
        inputMode="numeric"
        label={t.maxBlocks}
        min={1}
        max={12}
        defaultValue={values.max_blocks}
      />
      <Field
        {...minutes}
        id="buffer_minutes"
        name="buffer_minutes"
        label={t.buffer}
        hint={t.bufferHint}
        min={0}
        max={240}
        value={buffer}
        onChange={({ target }) => {
          setBuffer(target.value)
          if (follows) setStep(suggested(block, target.value))
        }}
      />
      <Field
        {...minutes}
        id="slot_step_minutes"
        name="slot_step_minutes"
        label={t.step}
        hint={t.stepHint}
        min={5}
        max={MAX_STEP}
        value={step}
        onChange={({ target }) => {
          setFollows(false)
          setStep(target.value)
        }}
      />
    </>
  )
}

export function CalendarForm({
  me,
  calendar,
  onClose,
}: {
  me: Me
  calendar?: Calendar
  onClose: () => void
}) {
  const values = calendar ?? INITIAL
  const save = useSaveCalendar(me, calendar)
  const resources = useResources()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    const form = event.currentTarget
    const resourceIds = new FormData(form).getAll('resource_ids').map(String)
    save.mutate({ values: readForm(form), resourceIds }, { onSuccess: onClose })
  }

  return (
    <Card title={calendar ? t.editTitle : t.create} focusTitle>
      <form onSubmit={submit} className="max-w-md space-y-6">
        <div className="space-y-4">
          <Field
            id="name"
            name="name"
            label={t.name}
            defaultValue={values.name}
            maxLength={120}
            autoComplete="off"
          />
          <Field
            id="description"
            name="description"
            label={t.description}
            required={false}
            defaultValue={values.description ?? ''}
            maxLength={500}
            autoComplete="off"
          />
          <Field
            id="subject_label"
            name="subject_label"
            label={t.subjectLabel}
            hint={t.subjectHint}
            required={false}
            defaultValue={values.subject_label ?? ''}
            maxLength={80}
            autoComplete="off"
          />
          <fieldset>
            <legend className="font-medium">{t.color}</legend>
            <div className="mt-1 flex flex-wrap gap-x-4">
              {COLORS.map((color) => (
                <label key={color} className="flex min-h-11 items-center gap-2">
                  <input
                    type="radio"
                    name="color"
                    value={color}
                    defaultChecked={values.color === color}
                    className="accent-accent size-5"
                  />
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: `var(--cal-${color})` }}
                    className="size-4 rounded-full"
                  />
                  {texts.colors[color]}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <Group title={t.timesTitle}>
          <TimeFields values={values} />
        </Group>
        <Group title={t.resources}>
          <QueryStatus query={resources} />
          {resources.data?.length === 0 && <p>{t.noResources}</p>}
          {resources.data?.map((resource) => (
            <Checkbox
              key={resource.id}
              name="resource_ids"
              value={resource.id}
              defaultChecked={calendar?.resource_ids.includes(resource.id)}
              label={
                resource.is_active
                  ? resourceLabel(resource)
                  : `${resourceLabel(resource)} · ${texts.common.inactive}`
              }
            />
          ))}
        </Group>
        <Group title={t.rulesTitle}>
          <Field
            id="change_window"
            name="change_window"
            type="number"
            label={t.changeWindow}
            hint={t.changeWindowHint}
            min={0}
            max={8760}
            step="any"
            defaultValue={values.change_window_minutes / 60}
          />
          <Field
            id="min_notice"
            name="min_notice"
            type="number"
            label={t.minNotice}
            min={0}
            max={8760}
            step="any"
            defaultValue={values.min_notice_minutes / 60}
          />
          <Field
            id="max_advance_days"
            name="max_advance_days"
            type="number"
            inputMode="numeric"
            label={t.maxAdvance}
            min={1}
            max={730}
            defaultValue={values.max_advance_days}
          />
          <div>
            <Checkbox
              name="day_flow_enabled"
              defaultChecked={values.day_flow_enabled}
              label={t.dayFlow}
            />
            <Checkbox name="allow_no_show" defaultChecked={values.allow_no_show} label={t.noShow} />
            <Checkbox
              name="show_subject_on_display"
              defaultChecked={values.show_subject_on_display}
              label={t.showSubject}
            />
            {calendar && (
              <Checkbox name="is_active" defaultChecked={values.is_active} label={t.active} />
            )}
          </div>
        </Group>
        <RequestError error={save.error} />
        <div className="flex flex-wrap gap-3">
          {/* Sin la lista de recursos, guardar los quitaría todos. */}
          <Button type="submit" disabled={!resources.data} aria-disabled={save.isPending}>
            {save.isPending ? texts.common.saving : calendar ? texts.common.save : t.createSubmit}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {texts.common.cancel}
          </Button>
        </div>
      </form>
    </Card>
  )
}
