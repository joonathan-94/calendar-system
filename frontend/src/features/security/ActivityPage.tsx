import { useSearchParams } from 'react-router'

import type { Action, Me } from '../../shared/api/client'
import { formatInstant } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { Field, QueryStatus, Select } from '../../shared/ui/controls'
import { Badge, Empty, Page } from '../../shared/ui/layout'
import { Pager } from '../../shared/ui/Pager'
import { useTyping } from '../../shared/ui/typing'
import { usePageOffset } from '../../shared/ui/view'
import { ACTIVITY_SIZE, useActivity } from './security'

const t = texts.activity
const WARNINGS: Action[] = ['login_failed', 'account_locked']

export function ActivityPage({ me }: { me: Me }) {
  const [params, setParams] = useSearchParams()
  const [offset, setOffset] = usePageOffset(ACTIVITY_SIZE)
  const filter = (name: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    next.delete('pagina')
    setParams(next, { replace: true })
  }
  const query = params.get('texto') ?? ''
  const [text, setText] = useTyping(query, (value) => filter('texto', value))
  const action = (params.get('tipo') ?? '') as Action | ''
  const activity = useActivity(offset, query, action)
  const total = activity.data?.total ?? 0

  return (
    <Page title={t.title} intro={t.intro} width="list">
      <div className="space-y-5">
        <div className="grid max-w-2xl gap-3 sm:grid-cols-2">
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
            id="action"
            quiet
            label={t.filter}
            value={action}
            onChange={({ target }) => filter('tipo', target.value)}
          >
            <option value="">{t.all}</option>
            {Object.entries(t.actions).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <QueryStatus query={activity} skeleton />
        <ul
          aria-busy={activity.isPlaceholderData}
          className={`divide-line divide-y transition-opacity ${activity.isPlaceholderData ? 'opacity-60' : ''}`}
        >
          {activity.data?.items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2.5">
              <time dateTime={item.at} className="text-muted text-sm tabular-nums sm:basis-44">
                {formatInstant(item.at, me.company.timezone)}
              </time>
              <p className="min-w-0 flex-1 basis-64 break-words">
                {WARNINGS.includes(item.action) ? (
                  <Badge tone="warn">{t.actions[item.action]}</Badge>
                ) : (
                  <span className="font-semibold">{t.actions[item.action]}</span>
                )}{' '}
                {item.target}
              </p>
              <p className="text-muted text-sm break-all">
                {item.actor ?? t.nobody}
                {item.ip_address && ` ${t.from(item.ip_address)}`}
              </p>
            </li>
          ))}
        </ul>
        {activity.data && total === 0 && <Empty icon="list">{t.empty}</Empty>}
        <Pager offset={offset} size={ACTIVITY_SIZE} total={total} onOffset={setOffset} />
      </div>
    </Page>
  )
}
