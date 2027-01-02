import { useState } from 'react'

import type { Calendar, Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Button, Card, QueryStatus } from '../../shared/ui/controls'
import { CalendarForm } from './CalendarForm'
import { FieldsEditor } from './FieldsEditor'
import { ItemList } from './ItemList'
import { TemplatesPage } from './TemplatesPage'
import { useCalendars } from './catalog'

const t = texts.calendars

type View =
  { name: 'list' | 'create' | 'templates' } | { name: 'edit' | 'fields'; calendar: Calendar }

export function CalendarsPage({ me }: { me: Me }) {
  const [view, setView] = useState<View>({ name: 'list' })
  const calendars = useCalendars()
  const close = () => setView({ name: 'list' })

  switch (view.name) {
    case 'edit':
      return <CalendarForm me={me} calendar={view.calendar} onClose={close} />
    case 'create':
      return <CalendarForm me={me} onClose={close} />
    case 'fields':
      return <FieldsEditor me={me} calendar={view.calendar} onClose={close} />
    case 'templates':
      return <TemplatesPage me={me} onClose={close} />
  }
  return (
    <Card title={t.title}>
      <div className="space-y-4">
        <p className="text-muted">{t.intro}</p>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => setView({ name: 'templates' })}>{t.useTemplate}</Button>
          <Button variant="secondary" onClick={() => setView({ name: 'create' })}>
            {t.create}
          </Button>
        </div>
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
                <div className="flex flex-wrap gap-3">
                  <Button
                    variant="secondary"
                    aria-label={`${t.form} ${calendar.name}`}
                    onClick={() => setView({ name: 'fields', calendar })}
                  >
                    {t.form}
                  </Button>
                  <Button
                    variant="secondary"
                    aria-label={`${texts.common.edit} ${calendar.name}`}
                    onClick={() => setView({ name: 'edit', calendar })}
                  >
                    {texts.common.edit}
                  </Button>
                </div>
              </>
            )}
          />
        )}
      </div>
    </Card>
  )
}
