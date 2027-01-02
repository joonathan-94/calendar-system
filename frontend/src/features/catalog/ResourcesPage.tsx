import { useState, type FormEvent } from 'react'

import type { Affected, Me, Resource } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import {
  Actions,
  Button,
  Checkbox,
  Field,
  QueryStatus,
  RequestError,
} from '../../shared/ui/controls'
import { Badge, Page } from '../../shared/ui/layout'
import { TimezoneSelect } from '../../shared/ui/TimezoneSelect'
import { notify } from '../../shared/ui/toast'
import { useView } from '../../shared/ui/view'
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
    <Page title={resource ? t.editTitle : t.create} focusTitle>
      <form onSubmit={submit} className="max-w-md space-y-5">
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
        <TimezoneSelect
          id="timezone"
          name="timezone"
          label={t.timezone}
          hint={t.timezoneHint}
          current={resource?.timezone}
          inherited={t.inherited(me.company.timezone)}
        />
        {resource && (
          <Checkbox name="is_active" defaultChecked={resource.is_active} label={t.active} />
        )}
        <RequestError error={save.error} />
        <Actions>
          <Button type="submit" aria-disabled={save.isPending}>
            {save.isPending ? texts.common.saving : resource ? texts.common.save : t.createSubmit}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {texts.common.cancel}
          </Button>
        </Actions>
      </form>
    </Page>
  )
}

export function ResourcesPage({ me }: { me: Me }) {
  const view = useView()
  const resources = useResources()
  const canManage = me.permissions.includes('catalog.manage')
  const [affected, setAffected] = useState(0)
  const resource = resources.data?.find(({ id }) => id === view.id)

  if (view.name === 'horario' && resource) {
    return <ScheduleEditor me={me} resource={resource} onClose={view.close} />
  }
  if (view.name === 'editar' && resource && canManage) {
    const saved = ({ affected: count }: Partial<Affected>) => {
      setAffected(count ?? 0)
      notify(t.saved)
      view.close()
    }
    return <ResourceForm me={me} resource={resource} onSaved={saved} onClose={view.close} />
  }
  if (view.name === 'crear' && canManage) {
    // Sin horario, un recurso no ofrece cupos: es el paso siguiente natural.
    const defineSchedule = ({ id }: Resource) => view.open('horario', id, { replace: true })
    return <ResourceForm me={me} onSaved={defineSchedule} onClose={view.close} />
  }
  const create = (
    <Button icon="plus" onClick={() => view.open('crear')}>
      {t.create}
    </Button>
  )
  return (
    <Page
      title={t.title}
      intro={t.intro}
      width="list"
      actions={canManage && resources.data?.length !== 0 && create}
    >
      <div className="space-y-4">
        <AffectedNotice message={affected > 0 && texts.affected.caused(affected)} />
        <QueryStatus query={resources} skeleton />
        {resources.data && (
          <ItemList
            items={resources.data}
            empty={t.empty}
            icon="resource"
            action={canManage && create}
            textOf={resourceLabel}
            render={(item) => (
              <>
                <div className="min-w-0 flex-1 basis-40">
                  <p className="font-semibold break-words">
                    {item.name} {!item.has_schedule && <Badge tone="warn">{t.noSchedule}</Badge>}{' '}
                    {!item.is_active && <Badge>{texts.common.inactive}</Badge>}
                  </p>
                  <p className="text-muted text-sm break-words">
                    {[item.location, item.timezone].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    icon="clock"
                    aria-label={`${t.schedule} ${resourceLabel(item)}`}
                    onClick={() => {
                      setAffected(0)
                      view.open('horario', item.id)
                    }}
                  >
                    {t.schedule}
                  </Button>
                  {canManage && (
                    <Button
                      variant="secondary"
                      icon="edit"
                      aria-label={`${texts.common.edit} ${resourceLabel(item)}`}
                      onClick={() => {
                        setAffected(0)
                        view.open('editar', item.id)
                      }}
                    >
                      {texts.common.edit}
                    </Button>
                  )}
                </div>
              </>
            )}
          />
        )}
      </div>
    </Page>
  )
}
