import type { Me } from '../../shared/api/client'
import { formatInstant } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { Button, QueryStatus, RequestError } from '../../shared/ui/controls'
import { Badge } from '../../shared/ui/layout'
import { notify } from '../../shared/ui/toast'
import { deviceName } from './device'
import { useCloseSessions, useSessions, type Scope } from './security'

const t = texts.sessions

export function SessionList({ me, scope }: { me: Me; scope: Scope }) {
  const sessions = useSessions(scope)
  const close = useCloseSessions(me, scope)
  const own = scope === '/auth/sessions'
  const when = (instant: string) => formatInstant(instant, me.company.timezone)
  const run = (id?: string) =>
    !close.isPending && close.mutate(id, { onSuccess: () => notify(t.closed) })

  return (
    <div className="space-y-3">
      <QueryStatus query={sessions} />
      <ul className="divide-line divide-y">
        {sessions.data?.map((item) => {
          const device = deviceName(item.user_agent)
          const who = own ? device : item.full_name
          return (
            <li key={item.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0">
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-semibold break-words">
                  {who} {item.current && <Badge>{t.current}</Badge>}
                </p>
                <p className="text-muted text-sm break-words">
                  {[own ? null : item.username, own ? null : device, item.ip_address]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <p className="text-muted text-xs">
                  {t.since(when(item.created_at))} · {t.seen(when(item.last_seen_at))}
                </p>
              </div>
              {!item.current && (
                <Button
                  variant="secondary"
                  onClick={() => run(item.id)}
                  aria-label={t.closeLabel(who)}
                >
                  {t.close}
                </Button>
              )}
            </li>
          )
        })}
      </ul>
      {own && (sessions.data?.length ?? 0) > 1 && (
        <Button variant="secondary" onClick={() => run()}>
          {t.closeOthers}
        </Button>
      )}
      <RequestError error={close.error} />
    </div>
  )
}
