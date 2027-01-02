import { useState, type FormEvent, type ReactNode } from 'react'

import type { Calendar, CalendarColor, Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import {
  Actions,
  Button,
  Checkbox,
  Field,
  QueryStatus,
  RequestError,
} from '../../shared/ui/controls'
import { Page, Section } from '../../shared/ui/layout'
import { resourceLabel, useResources, useSaveCalendar, type CalendarValues } from './catalog'
import { useCalendarDefaults } from './defaults'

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
    <Section title={title}>
      <fieldset className="space-y-5">
        <legend className="sr-only">{title}</legend>
        {children}
      </fieldset>
    </Section>
  )
}

const PAIR = 'grid items-start gap-x-5 gap-y-5 sm:grid-cols-2'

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
    <div className={PAIR}>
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
    </div>
  )
}

type Props = { me: Me; calendar?: Calendar; onSaved: () => void; onClose: () => void }

/** Un calendario nuevo espera las reglas de la empresa antes de mostrar el formulario. */
export function CalendarForm(props: Props) {
  const defaults = useCalendarDefaults(!props.calendar)
  if (!props.calendar && defaults.isPending) return <QueryStatus query={defaults} skeleton />
  const proposed = defaults.data && {
    ...INITIAL,
    ...defaults.data,
    slot_step_minutes: Math.min(
      defaults.data.block_minutes + defaults.data.buffer_minutes,
      MAX_STEP,
    ),
  }
  return <Form {...props} values={props.calendar ?? proposed ?? INITIAL} />
}

function Form({ me, calendar, values, onSaved, onClose }: Props & { values: CalendarValues }) {
  const save = useSaveCalendar(me, calendar)
  const resources = useResources()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    const form = event.currentTarget
    const resourceIds = new FormData(form).getAll('resource_ids').map(String)
    save.mutate({ values: readForm(form), resourceIds }, { onSuccess: onSaved })
  }

  return (
    <Page title={calendar ? t.editTitle : t.create} focusTitle plain>
      <form onSubmit={submit} className="space-y-5">
        <Group title={t.generalTitle}>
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
            <legend className="mb-1.5 text-sm font-semibold">{t.color}</legend>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((color) => (
                <label
                  key={color}
                  className="hover:bg-hover has-checked:border-accent has-checked:bg-accent-soft border-line flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border px-3 pointer-fine:min-h-10"
                >
                  <input
                    type="radio"
                    name="color"
                    value={color}
                    defaultChecked={values.color === color}
                    className="accent-accent size-4"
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
        </Group>
        <Group title={t.timesTitle}>
          <TimeFields values={values} />
        </Group>
        <Group title={t.resources}>
          <QueryStatus query={resources} />
          {resources.data?.length === 0 && <p>{t.noResources}</p>}
          <div className="grid gap-x-5 sm:grid-cols-2">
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
          </div>
        </Group>
        <Group title={t.rulesTitle}>
          <div className={PAIR}>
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
          </div>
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
        <Actions>
          {/* Sin la lista de recursos, guardar los quitaría todos. */}
          <Button type="submit" disabled={!resources.data} aria-disabled={save.isPending}>
            {save.isPending ? texts.common.saving : calendar ? texts.common.save : t.createSubmit}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {texts.common.cancel}
          </Button>
        </Actions>
      </form>
    </Page>
  )
}
