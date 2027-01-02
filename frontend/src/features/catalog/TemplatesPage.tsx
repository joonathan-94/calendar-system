import { useState, type FormEvent } from 'react'

import type { Me, Resource, Template } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import {
  Button,
  Card,
  Checkbox,
  ErrorMessage,
  Field,
  QueryStatus,
  RequestError,
  TextArea,
} from '../../shared/ui/controls'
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
  onClose,
}: {
  me: Me
  template: Template
  resources: Resource[]
  onBack: () => void
  onClose: () => void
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
      { onSuccess: onClose },
    )
  }

  return (
    <Card title={t.formTitle} focusTitle>
      <form onSubmit={submit} className="max-w-md space-y-6">
        <div>
          <h2 className="font-semibold">{template.title}</h2>
          <p className="text-muted">{template.summary}</p>
          <h3 className="mt-4 font-medium">{t.includes}</h3>
          <ul className="mt-1 list-disc space-y-1 pl-6">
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
            <legend className="font-medium">{t.existing}</legend>
            <p className="text-muted text-sm">{t.existingHint}</p>
            {available.map((resource) => (
              <Checkbox
                key={resource.id}
                name="resource_ids"
                value={resource.id}
                defaultChecked={matches.includes(resource)}
                label={resourceLabel(resource)}
              />
            ))}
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
        <div className="flex flex-wrap gap-3">
          <Button type="submit" aria-disabled={create.isPending}>
            {create.isPending ? texts.common.saving : texts.calendars.createSubmit}
          </Button>
          <Button variant="secondary" onClick={onBack}>
            {texts.common.back}
          </Button>
        </div>
      </form>
    </Card>
  )
}

export function TemplatesPage({ me, onClose }: { me: Me; onClose: () => void }) {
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
        onClose={onClose}
      />
    )
  }
  return (
    <Card title={t.title} focusTitle>
      <div className="space-y-6">
        <p className="text-muted">{t.intro}</p>
        <QueryStatus query={templates} />
        {templates.data && <QueryStatus query={resources} />}
        {templates.data &&
          CATEGORIES.map((category) => (
            <section key={category}>
              <h2 className="font-semibold">{t.categories[category]}</h2>
              <ul className="mt-2">
                {templates.data
                  .filter((template) => template.category === category)
                  .map((template) => (
                    <li
                      key={template.key}
                      className="border-line flex flex-wrap items-center justify-between gap-3 border-t py-3"
                    >
                      <div className="min-w-0 flex-1 basis-52">
                        <h3 className="font-medium">{template.title}</h3>
                        <p className="text-muted text-sm">{template.summary}</p>
                      </div>
                      <Button
                        variant="secondary"
                        aria-label={`${t.choose} ${template.title}`}
                        onClick={() => setChosen(template)}
                      >
                        {t.choose}
                      </Button>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        <Button variant="secondary" onClick={onClose}>
          {texts.common.back}
        </Button>
      </div>
    </Card>
  )
}
