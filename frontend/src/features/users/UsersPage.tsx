import { useState } from 'react'

import type { Me, User } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Button, Card, RequestError } from '../../shared/ui/controls'
import { CreateUser, EditUser } from './UserForms'
import { PAGE_SIZE, useUsers } from './users'

function UserRow({ user, own, onEdit }: { user: User; own: boolean; onEdit: () => void }) {
  const marks = [
    own && texts.users.you,
    !user.is_active && texts.users.inactive,
    user.must_change_password && texts.users.temporary,
  ].filter(Boolean)
  return (
    <li className="border-line flex flex-wrap items-center justify-between gap-3 border-t py-3">
      <div className="min-w-0 flex-1 basis-52">
        <p className="font-medium break-words">{user.full_name}</p>
        <p className="text-muted text-sm break-all">{user.username}</p>
        <p className="text-sm">{[texts.roles[user.role], ...marks].join(' · ')}</p>
      </div>
      <Button
        variant="secondary"
        onClick={onEdit}
        aria-label={`${texts.users.edit} ${user.full_name}`}
      >
        {texts.users.edit}
      </Button>
    </li>
  )
}

export function UsersPage({ me }: { me: Me }) {
  const [offset, setOffset] = useState(0)
  const [view, setView] = useState<'list' | 'create' | User>('list')
  const users = useUsers(offset)
  const close = () => setView('list')

  if (view === 'create') return <CreateUser me={me} onClose={close} />
  if (view !== 'list') return <EditUser me={me} user={view} onClose={close} />

  const total = users.data?.total ?? 0
  return (
    <Card title={texts.users.title}>
      <Button onClick={() => setView('create')}>{texts.users.create}</Button>
      {users.isPending && (
        <p role="status" className="mt-4">
          {texts.loading}
        </p>
      )}
      {users.isError && (
        <div className="mt-4 space-y-4">
          <RequestError error={users.error} />
          <Button variant="secondary" onClick={() => void users.refetch()}>
            {texts.retry}
          </Button>
        </div>
      )}
      {users.data && (
        <ul className="mt-4">
          {users.data.items.map((user) => (
            <UserRow
              key={user.id}
              user={user}
              own={user.id === me.user.id}
              onEdit={() => setView(user)}
            />
          ))}
        </ul>
      )}
      {total > PAGE_SIZE && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            disabled={offset === 0}
            onClick={() => setOffset(offset - PAGE_SIZE)}
          >
            {texts.users.previous}
          </Button>
          <span>{texts.users.range(offset + 1, Math.min(offset + PAGE_SIZE, total), total)}</span>
          <Button
            variant="secondary"
            disabled={offset + PAGE_SIZE >= total}
            onClick={() => setOffset(offset + PAGE_SIZE)}
          >
            {texts.users.next}
          </Button>
        </div>
      )}
    </Card>
  )
}
