import { useState, type FormEvent } from 'react'

import type { Me, User } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Actions, Button, Checkbox, Field, RequestError, Select } from '../../shared/ui/controls'
import { Page } from '../../shared/ui/layout'
import { formatInstant } from '../../shared/dates'
import { notify } from '../../shared/ui/toast'
import { useRoles } from './roles'
import { suggestUsername } from './username'
import {
  parseRole,
  roleValue,
  useCreateUser,
  useResetPassword,
  useUnlockUser,
  useUpdateUser,
  type UserForm,
} from './users'

/** Los roles del sistema y los propios; `user` conserva el suyo mientras carga la lista. */
export function RoleOptions({ user }: { user?: User }) {
  const custom = useRoles().data?.custom
  const own = user?.custom_role_id ? [{ id: user.custom_role_id, name: user.role_name ?? '' }] : []
  const listed = custom ?? own
  return (
    <>
      <optgroup label={texts.users.systemRoles}>
        {Object.entries(texts.roles)
          .filter(([role]) => role !== 'custom')
          .map(([role, label]) => (
            <option key={role} value={role}>
              {label}
            </option>
          ))}
      </optgroup>
      {listed.length > 0 && (
        <optgroup label={texts.users.customRoles}>
          {listed.map(({ id, name }) => (
            <option key={id} value={`custom:${id}`}>
              {name}
            </option>
          ))}
        </optgroup>
      )}
    </>
  )
}

function UserFields({ user }: { user?: User }) {
  const [role, setRole] = useState(user ? roleValue(user.role, user.custom_role_id) : 'operator')
  const roles = useRoles().data
  const chosen = parseRole(role)
  const hint =
    roles?.custom.find(({ id }) => id === chosen.custom_role_id)?.description ||
    texts.roleHints[chosen.role]
  const [username, setUsername] = useState(user?.username ?? '')
  // Se sugiere a partir del nombre hasta que la persona lo escribe a mano.
  const [edited, setEdited] = useState(user !== undefined)
  return (
    <>
      <Field
        id="full_name"
        name="full_name"
        label={texts.users.name}
        defaultValue={user?.full_name}
        onChange={(event) => {
          if (!edited) setUsername(suggestUsername(event.target.value))
        }}
        maxLength={120}
        autoComplete="off"
      />
      <Field
        id="username"
        name="username"
        label={texts.users.username}
        hint={texts.users.usernameHint}
        value={username}
        onChange={(event) => {
          setEdited(true)
          setUsername(event.target.value.toLowerCase())
        }}
        pattern="[a-z0-9]+([._\-][a-z0-9]+)*"
        title={texts.users.usernameHint}
        minLength={3}
        maxLength={40}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
      />
      <Select
        id="role"
        name="role"
        label={texts.users.role}
        hint={hint}
        value={role}
        onChange={(event) => setRole(event.target.value)}
      >
        <RoleOptions user={user} />
      </Select>
    </>
  )
}

function readForm(form: HTMLFormElement): UserForm {
  const data = new FormData(form)
  return {
    username: String(data.get('username')),
    full_name: String(data.get('full_name')),
    ...parseRole(String(data.get('role'))),
  }
}

export function TemporaryPasswordCard({
  name,
  password,
  onDone,
}: {
  name: string
  password: string
  onDone: () => void
}) {
  const [message, setMessage] = useState('')

  async function copy() {
    try {
      await navigator.clipboard.writeText(password)
      setMessage(texts.users.copied)
    } catch {
      setMessage(texts.users.copyFailed)
    }
  }

  return (
    <Page title={texts.users.passwordTitle} focusTitle>
      <div className="space-y-4">
        <p className="font-semibold break-words">{name}</p>
        <p className="bg-accent-soft rounded-xl p-4 font-mono text-xl font-semibold break-all select-all">
          {password}
        </p>
        <p>{texts.users.passwordHint}</p>
        <Actions>
          <Button icon="copy" onClick={() => void copy()}>
            {texts.users.copy}
          </Button>
          <Button variant="secondary" onClick={onDone}>
            {texts.users.done}
          </Button>
        </Actions>
        <p role="status">{message}</p>
      </div>
    </Page>
  )
}

export function CreateUser({ me, onClose }: { me: Me; onClose: () => void }) {
  const create = useCreateUser(me)

  if (create.isSuccess) {
    return (
      <TemporaryPasswordCard
        name={create.data.user.full_name}
        password={create.data.temporary_password}
        onDone={onClose}
      />
    )
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!create.isPending) create.mutate(readForm(event.currentTarget))
  }

  return (
    <Page title={texts.users.createTitle} focusTitle>
      <form onSubmit={submit} className="max-w-md space-y-5">
        <UserFields />
        <RequestError error={create.error} />
        <Actions>
          <Button type="submit" aria-disabled={create.isPending}>
            {create.isPending ? texts.common.saving : texts.users.createSubmit}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {texts.common.cancel}
          </Button>
        </Actions>
      </form>
    </Page>
  )
}

export function EditUser({
  me,
  user,
  onSaved,
  onClose,
}: {
  me: Me
  user: User
  onSaved: () => void
  onClose: () => void
}) {
  const update = useUpdateUser(me, user)
  const reset = useResetPassword(me, user)
  const [confirming, setConfirming] = useState(false)
  const unlock = useUnlockUser(me, user)
  const lockedUntil = unlock.isSuccess ? null : user.locked_until

  if (reset.isSuccess) {
    return (
      <TemporaryPasswordCard
        name={user.full_name}
        password={reset.data.temporary_password}
        onDone={onClose}
      />
    )
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (update.isPending) return
    const form = event.currentTarget
    const isActive = new FormData(form).has('is_active')
    update.mutate({ ...readForm(form), is_active: isActive }, { onSuccess: onSaved })
  }

  return (
    <Page title={texts.users.editTitle} focusTitle>
      {lockedUntil && (
        <div className="bg-warn-soft text-warn mb-5 flex max-w-md flex-wrap items-center gap-3 rounded-xl p-4">
          <p className="min-w-0 flex-1 basis-48">
            {texts.users.lockedHint(formatInstant(lockedUntil, me.company.timezone))}
          </p>
          <Button
            variant="secondary"
            aria-disabled={unlock.isPending}
            onClick={() =>
              !unlock.isPending &&
              unlock.mutate(undefined, { onSuccess: () => notify(texts.users.unlocked) })
            }
          >
            {texts.users.unlock}
          </Button>
          <RequestError error={unlock.error} />
        </div>
      )}
      <form onSubmit={submit} className="max-w-md space-y-5">
        <UserFields user={user} />
        <Checkbox name="is_active" defaultChecked={user.is_active} label={texts.users.active} />
        <p className="text-muted text-sm">{texts.users.accessHint}</p>
        <RequestError error={update.error} />
        <Actions>
          <Button type="submit" aria-disabled={update.isPending}>
            {update.isPending ? texts.common.saving : texts.common.save}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {texts.common.cancel}
          </Button>
        </Actions>
      </form>
      {/* La contraseña propia se cambia en Mi cuenta. */}
      {user.id !== me.user.id && (
        <div className="border-line mt-6 space-y-4 border-t pt-6">
          {confirming ? (
            <>
              <p role="alert">{texts.users.resetConfirm}</p>
              <Actions>
                <Button
                  variant="danger"
                  aria-disabled={reset.isPending}
                  onClick={() => !reset.isPending && reset.mutate()}
                >
                  {texts.users.resetSubmit}
                </Button>
                <Button variant="secondary" onClick={() => setConfirming(false)}>
                  {texts.common.cancel}
                </Button>
              </Actions>
            </>
          ) : (
            <Button variant="secondary" icon="key" onClick={() => setConfirming(true)}>
              {texts.users.reset}
            </Button>
          )}
          <RequestError error={reset.error} />
        </div>
      )}
    </Page>
  )
}
