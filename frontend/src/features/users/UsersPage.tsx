import { useSearchParams } from 'react-router'

import type { Me, User } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Button, Field, QueryStatus, Select } from '../../shared/ui/controls'
import { Avatar, Badge, Empty, Page } from '../../shared/ui/layout'
import { Pager } from '../../shared/ui/Pager'
import { notify } from '../../shared/ui/toast'
import { useTyping } from '../../shared/ui/typing'
import { usePageOffset, useView } from '../../shared/ui/view'
import { formatInstant } from '../../shared/dates'
import { roleName } from './roleName'
import { CreateUser, EditUser, RoleOptions } from './UserForms'
import { PAGE_SIZE, useUsers } from './users'

const t = texts.users

function UserRow({
  user,
  own,
  timezone,
  onEdit,
}: {
  user: User
  own: boolean
  timezone: string
  onEdit: () => void
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3.5 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
        <Avatar name={user.full_name} />
        <div className="min-w-0">
          <p className="font-semibold break-words">
            {user.full_name} {own && <Badge>{t.you}</Badge>}
          </p>
          <p className="text-muted text-sm break-all">{user.username}</p>
          <p className="text-muted text-xs">
            {user.last_login_at
              ? t.lastLogin(formatInstant(user.last_login_at, timezone))
              : t.neverLogin}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:basis-64">
        <span className="text-sm font-medium break-words">{roleName(user)}</span>
        {user.locked_until && <Badge tone="warn">{t.locked}</Badge>}
        {!user.is_active && <Badge>{t.inactive}</Badge>}
        {user.must_change_password && <Badge tone="warn">{t.temporary}</Badge>}
      </div>
      <Button
        variant="secondary"
        icon="edit"
        onClick={onEdit}
        aria-label={`${t.edit} ${user.full_name}`}
      >
        {t.edit}
      </Button>
    </li>
  )
}

export function UsersPage({ me }: { me: Me }) {
  const view = useView()
  const [params, setParams] = useSearchParams()
  const [offset, setOffset] = usePageOffset(PAGE_SIZE)
  const query = params.get('texto') ?? ''
  const filter = (name: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    next.delete('pagina')
    setParams(next, { replace: true })
  }
  const [text, setText] = useTyping(query, (value) => filter('texto', value))
  const role = params.get('rol') ?? ''
  const status = params.get('estado') ?? ''
  const users = useUsers(offset, { text: query, role, status })
  const user = users.data?.items.find(({ id }) => id === view.id)

  if (view.name === 'crear') return <CreateUser me={me} onClose={view.close} />
  if (view.name === 'editar' && user) {
    const saved = () => {
      notify(t.saved)
      view.close()
    }
    return <EditUser me={me} user={user} onSaved={saved} onClose={view.close} />
  }

  const total = users.data?.total ?? 0
  return (
    <Page
      title={t.title}
      intro={t.intro}
      width="list"
      actions={
        <Button icon="plus" onClick={() => view.open('crear')}>
          {t.create}
        </Button>
      }
    >
      <div className="space-y-5">
        <div className="grid max-w-3xl gap-3 sm:grid-cols-[2fr_1fr_1fr]">
          <Field
            id="text"
            type="search"
            quiet
            required={false}
            label={t.search}
            placeholder={t.search}
            maxLength={120}
            autoComplete="off"
            value={text}
            onChange={({ target }) => setText(target.value)}
          />
          <Select
            id="role_filter"
            quiet
            label={t.filterRole}
            value={role}
            onChange={({ target }) => filter('rol', target.value)}
          >
            <option value="">{t.allRoles}</option>
            <RoleOptions />
          </Select>
          <Select
            id="status_filter"
            quiet
            label={t.filterStatus}
            value={status}
            onChange={({ target }) => filter('estado', target.value)}
          >
            <option value="">{t.allStatus}</option>
            {Object.entries(t.status).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <QueryStatus query={users} skeleton />
        {users.data && (
          <ul
            aria-busy={users.isPlaceholderData}
            className={`divide-line divide-y transition-opacity ${users.isPlaceholderData ? 'opacity-60' : ''}`}
          >
            {users.data.items.map((item) => (
              <UserRow
                key={item.id}
                user={item}
                own={item.id === me.user.id}
                timezone={me.company.timezone}
                onEdit={() => view.open('editar', item.id)}
              />
            ))}
          </ul>
        )}
        {users.data && total === 0 && <Empty icon="users">{t.notFound}</Empty>}
        <Pager offset={offset} size={PAGE_SIZE} total={total} onOffset={setOffset} />
      </div>
    </Page>
  )
}
