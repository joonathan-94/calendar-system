import { useState, type FormEvent } from 'react'

import type { Me, Resource, Template } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import {
  Actions,
  Button,
  Checkbox,
  ErrorMessage,
  Field,
  QueryStatus,
  RequestError,
  TextArea,
} from '../../shared/ui/controls'
import { Page, Section } from '../../shared/ui/layout'
import { resourceLabel, useCreateFromTemplate, useResources, useTemplates } from './catalog'
import { describeDays, toTime } from './schedule'

const t = texts.templates
const CATEGORIES = Object.keys(t.categories) as Template['category'][]

function summary({ calendar, fields, schedule }: Template): string[] {
  const { block_minutes: block, buffer_minutes: buffer } = calendar
  const hours = schedule.map(
    ({ weekdays, start_minute, end_minute }) =>
      `${describeDays(weekdays, texts.weekdays)}, ${toTime(start_minute)} a ${toTime(end_minute)}`,
  )
  return [
    t.subject(calendar.subject_label ?? texts.fields.subject),
    t.block(block, block * calendar.max_blocks),
    ...(buffer ? [t.buffer(buffer)] : []),
    t.fields(fields.map(({ label }) => label).join(', ')),
    t.schedule(hours.join('; ')),
  ]
}

function TemplateForm({
  me,
  template,
  resources,
  onBack,
  onCreated,
}: {
  me: Me
  template: Template
  resources: Resource[]
  onBack: () => void
  onCreated: () => void
}) {
  const create = useCreateFromTemplate(me)
  const [missing, setMissing] = useState(false)
  const available = resources.filter((resource) => resource.is_active)
  // Un andén que ya existe se propone para compartir, no para duplicar (DR-41).
  const matches = available.filter(({ name }) => template.resources.includes(name))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (create.isPending) return
    const data = new FormData(event.currentTarget)
    const resource_ids = data.getAll('resource_ids').map(String)
    const new_resources = String(data.get('new_resources'))
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    const empty = resource_ids.length + new_resources.length === 0
    setMissing(empty)
    if (empty) return
    create.mutate(
      {
        template: template.key,
        name: String(data.get('name')),
        resource_ids,
        new_resources,
        location: String(data.get('location')).trim() || null,
      },
      { onSuccess: onCreated },
    )
  }

  return (
    <Page title={t.formTitle} focusTitle>
      <form onSubmit={submit} className="max-w-lg space-y-6">
        <div className="bg-bg rounded-xl p-4">
          <h2 className="text-lg font-bold">{template.title}</h2>
          <p className="text-muted">{template.summary}</p>
          <h3 className="mt-4 text-sm font-semibold">{t.includes}</h3>
          <ul className="text-muted mt-1 list-disc space-y-1 pl-5">
            {summary(template).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
        <Field
          id="name"
          name="name"
          label={texts.calendars.name}
          defaultValue={template.calendar.name}
          maxLength={120}
          autoComplete="off"
        />
        {available.length > 0 && (
          <fieldset>
            <legend className="text-sm font-semibold">{t.existing}</legend>
            <p className="text-muted text-sm">{t.existingHint}</p>
            <div className="grid gap-x-5 sm:grid-cols-2">
              {available.map((resource) => (
                <Checkbox
                  key={resource.id}
                  name="resource_ids"
                  value={resource.id}
                  defaultChecked={matches.includes(resource)}
                  label={resourceLabel(resource)}
                />
              ))}
            </div>
          </fieldset>
        )}
        <TextArea
          id="new_resources"
          name="new_resources"
          label={t.added}
          hint={t.addedHint}
          rows={3}
          defaultValue={matches.length > 0 ? '' : template.resources.join('\n')}
        />
        <Field
          id="location"
          name="location"
          label={t.location}
          hint={texts.resources.locationHint}
          required={false}
          maxLength={160}
          autoComplete="off"
        />
        {missing && <ErrorMessage>{t.noResource}</ErrorMessage>}
        <RequestError error={create.error} />
        <Actions>
          <Button type="submit" aria-disabled={create.isPending}>
            {create.isPending ? texts.common.saving : texts.calendars.createSubmit}
          </Button>
          <Button variant="secondary" onClick={onBack}>
            {texts.common.back}
          </Button>
        </Actions>
      </form>
    </Page>
  )
}

export function TemplatesPage({
  me,
  onCreated,
  onClose,
}: {
  me: Me
  onCreated: () => void
  onClose: () => void
}) {
  const templates = useTemplates()
  const resources = useResources()
  const [chosen, setChosen] = useState<Template | null>(null)

  if (chosen && resources.data) {
    return (
      <TemplateForm
        me={me}
        template={chosen}
        resources={resources.data}
        onBack={() => setChosen(null)}
        onCreated={onCreated}
      />
    )
  }
  return (
    <Page title={t.title} intro={t.intro} width="list" focusTitle plain>
      <QueryStatus query={templates} skeleton />
      {templates.data && <QueryStatus query={resources} />}
      {templates.data &&
        CATEGORIES.map((category) => (
          <Section key={category} title={t.categories[category]}>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {templates.data
                .filter((template) => template.category === category)
                .map((template) => (
                  <li key={template.key}>
                    {/* Toda la ficha es el botón: se elige de un toque. */}
                    <button
                      type="button"
                      onClick={() => setChosen(template)}
                      className="pressable border-line hover:border-accent hover:bg-accent-soft focus-visible:outline-accent flex h-full w-full flex-col rounded-xl border p-4 text-left focus-visible:outline-2"
                    >
                      <span className="flex items-center gap-2.5 font-semibold">
                        <span
                          aria-hidden="true"
                          className="size-3 shrink-0 rounded-full"
                          style={{ background: `var(--cal-${template.calendar.color})` }}
                        />
                        <span className="sr-only">{t.choose}</span> {template.title}
                      </span>
                      <span className="text-muted mt-1 block text-sm">{template.summary}</span>
                    </button>
                  </li>
                ))}
            </ul>
          </Section>
        ))}
      <Button variant="secondary" onClick={onClose}>
        {texts.common.back}
      </Button>
    </Page>
  )
}
