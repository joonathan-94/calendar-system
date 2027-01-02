import { useState, type FormEvent } from 'react'

import type { Affected, Me, Resource } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import {
  Button,
  Card,
  Checkbox,
  Field,
  QueryStatus,
  RequestError,
  Select,
} from '../../shared/ui/controls'
import { AffectedNotice } from '../bookings/AffectedNotice'
import { ItemList } from './ItemList'
import { ScheduleEditor } from './ScheduleEditor'
import { resourceLabel, useResources, useSaveResource } from './catalog'

const t = texts.resources

function ResourceForm({
  me,
  resource,
  onSaved,
  onClose,
}: {
  me: Me
  resource?: Resource
  onSaved: (resource: Resource & Partial<Affected>) => void
  onClose: () => void
}) {
  const save = useSaveResource(me, resource)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    const data = new FormData(event.currentTarget)
    save.mutate(
      {
        name: String(data.get('name')),
        location: String(data.get('location')).trim() || null,
        timezone: String(data.get('timezone')) || null,
        is_active: data.has('is_active'),
      },
      { onSuccess: onSaved },
    )
  }

  return (
    <Card title={resource ? t.editTitle : t.create} focusTitle>
      <form onSubmit={submit} className="max-w-sm space-y-4">
        <Field
          id="name"
          name="name"
          label={t.name}
          defaultValue={resource?.name}
          maxLength={120}
          autoComplete="off"
        />
        <Field
          id="location"
          name="location"
          label={t.location}
          hint={t.locationHint}
          required={false}
          defaultValue={resource?.location ?? ''}
          maxLength={160}
          autoComplete="off"
        />
        <Select
          id="timezone"
          name="timezone"
          label={t.timezone}
          hint={t.timezoneHint}
          defaultValue={resource?.timezone ?? ''}
        >
          <option value="">{t.inherited(me.company.timezone)}</option>
          {[...new Set([resource?.timezone, ...Intl.supportedValuesOf('timeZone')])]
            .filter((timezone) => timezone != null)
            .toSorted()
            .map((timezone) => (
              <option key={timezone}>{timezone}</option>
            ))}
        </Select>
        {resource && (
          <Checkbox name="is_active" defaultChecked={resource.is_active} label={t.active} />
        )}
        <RequestError error={save.error} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" aria-disabled={save.isPending}>
            {save.isPending ? texts.common.saving : resource ? texts.common.save : t.createSubmit}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {texts.common.cancel}
          </Button>
        </div>
      </form>
    </Card>
  )
}

type View = { name: 'list' | 'create' } | { name: 'edit' | 'schedule'; resource: Resource }

export function ResourcesPage({ me }: { me: Me }) {
  const [view, setView] = useState<View>({ name: 'list' })
  const resources = useResources()
  const canManage = me.permissions.includes('catalog.manage')
  const [affected, setAffected] = useState(0)
  const close = () => setView({ name: 'list' })
  const edit = (resource: Resource) => {
    setAffected(0)
    setView({ name: 'edit', resource })
  }

  if (view.name === 'schedule') {
    return <ScheduleEditor me={me} resource={view.resource} onClose={close} />
  }
  if (view.name === 'edit') {
    const saved = (resource: Partial<Affected>) => {
      setAffected(resource.affected ?? 0)
      close()
    }
    return <ResourceForm me={me} resource={view.resource} onSaved={saved} onClose={close} />
  }
  if (view.name === 'create') {
    // Sin horario, un recurso no ofrece cupos: es el paso siguiente natural.
    const defineSchedule = (resource: Resource) => setView({ name: 'schedule', resource })
    return <ResourceForm me={me} onSaved={defineSchedule} onClose={close} />
  }
  return (
    <Card title={t.title}>
      <div className="space-y-4">
        <p className="text-muted">{t.intro}</p>
        {canManage && <Button onClick={() => setView({ name: 'create' })}>{t.create}</Button>}
        <AffectedNotice message={affected > 0 && texts.affected.caused(affected)} />
        <QueryStatus query={resources} />
        {resources.data && (
          <ItemList
            items={resources.data}
            empty={t.empty}
            render={(resource) => {
              const marks = [
                resource.location,
                resource.timezone,
                !resource.has_schedule && t.noSchedule,
                !resource.is_active && texts.common.inactive,
              ].filter(Boolean)
              return (
                <>
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="font-medium break-words">{resource.name}</p>
                    <p className="text-muted text-sm">{marks.join(' · ')}</p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Button
                      variant="secondary"
                      aria-label={`${t.schedule} ${resourceLabel(resource)}`}
                      onClick={() => setView({ name: 'schedule', resource })}
                    >
                      {t.schedule}
                    </Button>
                    {canManage && (
                      <Button
                        variant="secondary"
                        aria-label={`${texts.common.edit} ${resourceLabel(resource)}`}
                        onClick={() => edit(resource)}
                      >
                        {texts.common.edit}
                      </Button>
                    )}
                  </div>
                </>
              )
            }}
          />
        )}
      </div>
    </Card>
  )
}
