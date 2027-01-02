import type { Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Button, QueryStatus } from '../../shared/ui/controls'
import { Badge, Page } from '../../shared/ui/layout'
import { notify } from '../../shared/ui/toast'
import { useView } from '../../shared/ui/view'
import { CalendarForm } from './CalendarForm'
import { FieldsEditor } from './FieldsEditor'
import { ItemList } from './ItemList'
import { TemplatesPage } from './TemplatesPage'
import { useCalendars } from './catalog'

const t = texts.calendars

export function CalendarsPage({ me }: { me: Me }) {
  const view = useView()
  const calendars = useCalendars()
  const calendar = calendars.data?.find(({ id }) => id === view.id)
  const saved = () => {
    notify(t.saved)
    view.close()
  }

  if (view.name === 'crear') {
    return <CalendarForm me={me} onSaved={saved} onClose={view.close} />
  }
  if (view.name === 'plantillas') {
    return <TemplatesPage me={me} onCreated={saved} onClose={view.close} />
  }
  if (view.name === 'editar' && calendar) {
    return <CalendarForm me={me} calendar={calendar} onSaved={saved} onClose={view.close} />
  }
  if (view.name === 'formulario' && calendar) {
    return <FieldsEditor me={me} calendar={calendar} onClose={view.close} />
  }
  const fromTemplate = (
    <Button icon="layers" onClick={() => view.open('plantillas')}>
      {t.useTemplate}
    </Button>
  )
  const empty = calendars.data?.length === 0
  return (
    <Page
      title={t.title}
      intro={t.intro}
      width="list"
      actions={
        <>
          {!empty && fromTemplate}
          <Button variant="secondary" icon="plus" onClick={() => view.open('crear')}>
            {t.create}
          </Button>
        </>
      }
    >
      <QueryStatus query={calendars} skeleton />
      {calendars.data && (
        <ItemList
          items={calendars.data}
          empty={t.empty}
          icon="layers"
          action={fromTemplate}
          textOf={({ name, description }) => `${name} ${description ?? ''}`}
          cards
          render={(item) => (
            <>
              <div className="flex-1 space-y-3">
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: `var(--cal-${item.color})` }}
                  className="block h-1.5 w-12 rounded-full"
                />
                <div>
                  <p className="text-base font-bold break-words">
                    {item.name} {!item.is_active && <Badge>{texts.common.inactive}</Badge>}
                  </p>
                  {item.description && (
                    <p className="text-muted text-sm break-words">{item.description}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge>{t.summary(item.block_minutes, item.resource_ids.length)}</Badge>
                  {item.max_blocks > 1 && <Badge>{t.upTo(item.max_blocks)}</Badge>}
                  {item.buffer_minutes > 0 && <Badge>{t.margin(item.buffer_minutes)}</Badge>}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  aria-label={`${t.form} ${item.name}`}
                  onClick={() => view.open('formulario', item.id)}
                >
                  {t.form}
                </Button>
                <Button
                  variant="secondary"
                  icon="edit"
                  aria-label={`${texts.common.edit} ${item.name}`}
                  onClick={() => view.open('editar', item.id)}
                >
                  {texts.common.edit}
                </Button>
              </div>
            </>
          )}
        />
      )}
    </Page>
  )
}
