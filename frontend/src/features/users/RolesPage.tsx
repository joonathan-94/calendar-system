import { useState, type FormEvent } from 'react'

import type { CustomRole, Me, Permission, RoleList } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import {
  Actions,
  Button,
  Checkbox,
  Field,
  QueryStatus,
  RequestError,
} from '../../shared/ui/controls'
import { Badge, Empty, Page, Section } from '../../shared/ui/layout'
import { notify } from '../../shared/ui/toast'
import { useView } from '../../shared/ui/view'
import { useDeleteRole, useRoles, useSaveRole } from './roles'

const t = texts.roleAdmin

const GROUPS: [title: string, prefixes: string[]][] = [
  [t.groups.bookings, ['bookings.', 'slots.']],
  [t.groups.view, ['display.', 'reports.']],
  [t.groups.setup, ['catalog.', 'availability.', 'users.', 'settings.']],
]

const grouped = (permissions: Permission[]) =>
  GROUPS.map(
    ([title, prefixes]) =>
      [title, permissions.filter((item) => prefixes.some((p) => item.startsWith(p)))] as const,
  ).filter(([, items]) => items.length > 0)

/** Los permisos pedidos más todos los que necesitan. */
function withRequired(chosen: Iterable<Permission>, { requirements }: RoleList) {
  const result = new Set<Permission>()
  const pending = [...chosen]
  for (let item = pending.pop(); item; item = pending.pop()) {
    if (result.has(item)) continue
    result.add(item)
    pending.push(...(requirements.find((rule) => rule.permission === item)?.requires ?? []))
  }
  return result
}

function PermissionList({ permissions }: { permissions: Permission[] }) {
  if (permissions.length === 0) return <p className="text-muted text-sm">{t.none}</p>
  return (
    <details className="text-sm">
      <summary className="text-accent cursor-pointer py-1 font-semibold">{t.view}</summary>
      <ul className="text-muted list-disc space-y-0.5 pt-1 pl-5">
        {permissions.map((item) => (
          <li key={item}>{texts.permissions[item]}</li>
        ))}
      </ul>
    </details>
  )
}

function RoleForm({
  me,
  roles,
  role,
  onClose,
}: {
  me: Me
  roles: RoleList
  role?: CustomRole
  onClose: () => void
}) {
  const save = useSaveRole(me, role)
  // Lo marcado por la persona; lo que esto exige se calcula aparte, para poder desmarcarlo.
  const [chosen, setChosen] = useState(() => new Set<Permission>(role?.permissions))
  const effective = withRequired(chosen, roles)

  function toggle(permission: Permission, checked: boolean) {
    const next = new Set(effective)
    if (checked) next.add(permission)
    else next.delete(permission)
    setChosen(next)
  }

  const needed = (permission: Permission) =>
    [...effective].some(
      (other) => other !== permission && withRequired([other], roles).has(permission),
    )

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    const data = new FormData(event.currentTarget)
    save.mutate(
      {
        name: String(data.get('name')),
        description: String(data.get('description')) || null,
        permissions: [...effective],
      },
      {
        onSuccess: () => {
          notify(t.saved)
          onClose()
        },
      },
    )
  }

  return (
    <Page title={role ? t.editTitle : t.createTitle} focusTitle>
      <form onSubmit={submit} className="space-y-5">
        <div className="max-w-md space-y-5">
          <Field
            id="name"
            name="name"
            label={t.name}
            defaultValue={role?.name}
            maxLength={40}
            autoComplete="off"
          />
          <Field
            id="description"
            name="description"
            label={t.description}
            defaultValue={role?.description ?? ''}
            maxLength={160}
            required={false}
            autoComplete="off"
          />
        </div>
        <fieldset className="space-y-4">
          <legend className="text-base font-bold">{t.allowed}</legend>
          <p className="text-muted text-sm">{t.allowedHint}</p>
          <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
            {grouped(roles.assignable).map(([title, items]) => (
              <div key={title} role="group" aria-label={title}>
                <p className="text-muted text-sm font-semibold">{title}</p>
                {items.map((item) => (
                  <Checkbox
                    key={item}
                    label={texts.permissions[item]}
                    checked={effective.has(item)}
                    disabled={needed(item)}
                    title={needed(item) ? t.required : undefined}
                    onChange={({ target }) => toggle(item, target.checked)}
                  />
                ))}
              </div>
            ))}
          </div>
          <p className="text-muted text-sm">{t.reserved}</p>
        </fieldset>
        {role && role.users > 0 && <p className="text-muted text-sm">{t.accessHint}</p>}
        <RequestError error={save.error} />
        <Actions>
          <Button type="submit" aria-disabled={save.isPending}>
            {save.isPending ? texts.common.saving : role ? texts.common.save : t.submit}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {texts.common.cancel}
          </Button>
        </Actions>
      </form>
      {role && <RemoveRole me={me} role={role} onRemoved={onClose} />}
    </Page>
  )
}

function RemoveRole({ me, role, onRemoved }: { me: Me; role: CustomRole; onRemoved: () => void }) {
  const remove = useDeleteRole(me, role)
  const [confirming, setConfirming] = useState(false)
  const removed = () => {
    notify(t.removed)
    onRemoved()
  }
  return (
    <div className="border-line mt-6 space-y-4 border-t pt-6">
      {role.users > 0 ? (
        <p className="text-muted text-sm">{t.inUse}</p>
      ) : confirming ? (
        <>
          <p role="alert">{t.removeConfirm}</p>
          <Actions>
            <Button
              variant="danger"
              aria-disabled={remove.isPending}
              onClick={() => !remove.isPending && remove.mutate(undefined, { onSuccess: removed })}
            >
              {t.removeSubmit}
            </Button>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              {texts.common.cancel}
            </Button>
          </Actions>
        </>
      ) : (
        <Button variant="secondary" onClick={() => setConfirming(true)}>
          {t.remove}
        </Button>
      )}
      <RequestError error={remove.error} />
    </div>
  )
}

export function RolesPage({ me }: { me: Me }) {
  const view = useView()
  const roles = useRoles()
  const role = roles.data?.custom.find(({ id }) => id === view.id)

  if (roles.data && view.name === 'crear')
    return <RoleForm me={me} roles={roles.data} onClose={view.close} />
  if (roles.data && view.name === 'editar' && role)
    return <RoleForm me={me} roles={roles.data} role={role} onClose={view.close} />

  return (
    <Page
      title={t.title}
      intro={t.intro}
      width="list"
      plain
      actions={
        <Button icon="plus" onClick={() => view.open('crear')}>
          {t.create}
        </Button>
      }
    >
      <QueryStatus query={roles} skeleton />
      {roles.data && (
        <>
          <Section title={t.custom}>
            {roles.data.custom.length === 0 ? (
              <Empty icon="users">{t.empty}</Empty>
            ) : (
              <ul className="divide-line divide-y">
                {roles.data.custom.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-start gap-3 py-3 first:pt-0">
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="font-semibold break-words">
                        {item.name} <Badge>{t.people(item.users)}</Badge>
                      </p>
                      {item.description && (
                        <p className="text-muted text-sm break-words">{item.description}</p>
                      )}
                      <PermissionList permissions={item.permissions} />
                    </div>
                    <Button
                      variant="secondary"
                      icon="edit"
                      onClick={() => view.open('editar', item.id)}
                      aria-label={`${texts.users.edit} ${item.name}`}
                    >
                      {texts.users.edit}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title={t.system} hint={t.systemHint}>
            <ul className="divide-line divide-y">
              {roles.data.system.map((item) => (
                <li key={item.role} className="py-3 first:pt-0 last:pb-0">
                  <p className="font-semibold">
                    {texts.roles[item.role]} <Badge>{t.people(item.users)}</Badge>
                  </p>
                  <p className="text-muted text-sm">{texts.roleHints[item.role]}</p>
                  <PermissionList permissions={item.permissions} />
                </li>
              ))}
            </ul>
          </Section>
        </>
      )}
    </Page>
  )
}
