import { useState } from 'react'

import type { Calendar, Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Button, Card, QueryStatus } from '../../shared/ui/controls'
import { CalendarForm } from './CalendarForm'
import { ItemList } from './ItemList'
import { useCalendars } from './catalog'

const t = texts.calendars

export function CalendarsPage({ me }: { me: Me }) {
  const [view, setView] = useState<'list' | 'create' | Calendar>('list')
  const calendars = useCalendars()

  if (view !== 'list') {
    return (
      <CalendarForm
        me={me}
        calendar={view === 'create' ? undefined : view}
        onClose={() => setView('list')}
      />
    )
  }
  return (
    <Card title={t.title}>
      <div className="space-y-4">
        <p className="text-muted">{t.intro}</p>
        <Button onClick={() => setView('create')}>{t.create}</Button>
        <QueryStatus query={calendars} />
        {calendars.data && (
          <ItemList
            items={calendars.data}
            empty={t.empty}
            render={(calendar) => (
              <>
                <div className="flex min-w-0 flex-1 basis-52 gap-3">
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: `var(--cal-${calendar.color})` }}
                    className="w-1.5 shrink-0 rounded-full"
                  />
                  <div className="min-w-0">
                    <p className="font-medium break-words">{calendar.name}</p>
                    <p className="text-muted text-sm">
                      {t.summary(calendar.block_minutes, calendar.resource_ids.length)}
                      {!calendar.is_active && ` · ${texts.common.inactive}`}
                    </p>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  aria-label={`${texts.common.edit} ${calendar.name}`}
                  onClick={() => setView(calendar)}
                >
                  {texts.common.edit}
                </Button>
              </>
            )}
          />
        )}
      </div>
    </Card>
  )
}
