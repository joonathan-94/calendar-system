import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useSearchParams } from 'react-router'

import type { DisplayEntry, Me } from '../../shared/api/client'
import { formatDay, formatTime, formatTimes, today } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'
import { ReadingSettings } from '../../shared/theme/ReadingSettings'
import { Button, Checkbox, QueryStatus, Select } from '../../shared/ui/controls'
import { usePageTitle } from '../../shared/ui/title'
import { PROGRESS } from '../bookings/StatusLabel'
import { formatAnswer } from '../bookings/bookings'
import { BrandName } from '../branding/BrandName'
import { resourceLabel } from '../catalog/catalog'
import { HelpPanel } from '../help/HelpPanel'
import { useDisplay, useNow } from './display'

const t = texts.display
const LINK =
  'focus-visible:outline-accent inline-flex min-h-11 items-center underline focus-visible:outline-2'

function EntryRow({ entry, companyTimezone }: { entry: DisplayEntry; companyTimezone: string }) {
  const place = resourceLabel({ name: entry.resource_name, location: entry.resource_location })
  const progress = entry.progress && PROGRESS[entry.progress]
  return (
    <li className="fade-in border-control bg-surface flex flex-wrap items-center gap-x-6 gap-y-1 rounded-xl border px-4 py-3">
      <p className="text-[clamp(1.5rem,2vw,2.5rem)] font-bold whitespace-nowrap tabular-nums">
        {formatTimes(entry.start_at, entry.end_at, entry.timezone)}
      </p>
      <div className="min-w-0 flex-1 basis-48 break-words">
        <p className="text-[clamp(1.25rem,1.5vw,2rem)] leading-tight font-semibold">
          {entry.subject ?? place}
        </p>
        <div className="flex flex-wrap gap-x-4 text-[clamp(1rem,1.1vw,1.5rem)]">
          {entry.subject !== null && <p className="min-w-0">{place}</p>}
          {entry.details.map(({ label, type, value }) => (
            <p key={label} className="min-w-0">
              <span className="text-muted">{label}:</span> {formatAnswer(type, value)}
            </p>
          ))}
          {entry.timezone !== companyTimezone && (
            <p className="text-muted">{texts.slots.timezone(entry.timezone)}</p>
          )}
        </div>
      </div>
      {progress && (
        <p
          className={`rounded-lg px-3 py-1 text-[clamp(1rem,1.2vw,1.6rem)] font-semibold ${
            entry.progress === 'in_service' ? 'bg-accent text-on-accent' : 'border-control border'
          }`}
        >
          <span aria-hidden="true">{progress.icon} </span>
          {progress.text}
        </p>
      )}
    </li>
  )
}

/** Solo lectura y sin menú: se deja abierta en un televisor (docs/09 §3). */
export function DisplayPage({ me }: { me: Me }) {
  // Lo elegido vive en la dirección: basta guardarla como página de inicio del televisor.
  const [params, setParams] = useSearchParams()
  const calendarId = params.get('calendario') ?? ''
  const resourceId = params.get('recurso') ?? ''
  const theme = params.get('fondo') === 'claro' ? 'light' : 'dark'
  const display = useDisplay(calendarId, resourceId)
  const { data } = display
  const now = useNow(data?.offset ?? 0)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const helpButton = useRef<HTMLButtonElement>(null)
  const { timezone } = me.company

  // Un televisor no se recarga a mano: al actualizar el servidor toma la versión nueva.
  const outdated = data !== undefined && data.version !== me.version
  useEffect(() => {
    if (outdated) window.location.reload()
  }, [outdated])

  function change(name: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace: true })
  }

  const calendar = data?.calendars.find(({ id }) => id === calendarId)
  const resource = data?.resources.find(({ id }) => id === resourceId)
  const title =
    [calendar?.name, resource && resourceLabel(resource)].filter(Boolean).join(' · ') || t.title
  usePageTitle(title)

  const isCurrent = ({ progress, start_at }: DisplayEntry) =>
    progress === 'in_service' || Date.parse(start_at) <= now
  const sections = [
    { title: t.now, entries: data?.entries.filter(isCurrent) ?? [] },
    { title: t.next, entries: data?.entries.filter((entry) => !isCurrent(entry)) ?? [] },
  ]

  return (
    <div data-theme={theme} className="display bg-bg text-text flex min-h-dvh overflow-x-clip">
      <div className="drift flex min-w-0 flex-1 flex-col gap-5 p-6">
        <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
          <div className="min-w-0 text-[clamp(1.25rem,1.8vw,2.25rem)]">
            <BrandName
              company={me.company.name}
              theme={theme}
              showLogo={data?.show_logo ?? false}
            />
            <h1 className="text-[clamp(1.5rem,2.4vw,3rem)] font-bold break-words">{title}</h1>
          </div>
          <p className="text-right">
            <span className="block text-[clamp(2.5rem,5vw,6rem)] leading-none font-bold tabular-nums">
              {formatTime(now, timezone)}
            </span>
            <span className="text-[clamp(1rem,1.4vw,1.75rem)]">
              {formatDay(today(timezone, new Date(now)))}
            </span>
          </p>
        </header>
        <main className="flex-1 space-y-5">
          <div role="status">
            {data && display.isError && (
              <p className="border-control rounded-xl border-2 p-4 text-[clamp(1rem,1.4vw,1.75rem)] font-semibold">
                <span aria-hidden="true">! </span>
                {t.offline(formatTime(Date.parse(data.now), timezone))}
              </p>
            )}
          </div>
          <QueryStatus query={display} />
          {data?.entries.length === 0 && (
            <p className="text-[clamp(1.25rem,1.8vw,2.25rem)]">{t.empty}</p>
          )}
          {sections.map(
            (section) =>
              section.entries.length > 0 && (
                <section key={section.title} className="space-y-2">
                  <div className="text-muted flex items-baseline gap-3 text-[clamp(1.125rem,1.4vw,1.75rem)]">
                    <h2 className="font-semibold">{section.title}</h2>
                    {/* Las que no caben en la pantalla suben a medida que avanza el día. */}
                    <p>{t.count(section.entries.length)}</p>
                  </div>
                  <ul className="grid gap-3 xl:grid-cols-2">
                    {section.entries.map((entry) => (
                      <EntryRow
                        // Si cambia la hora o el avance es otra fila: así solo ella se funde.
                        key={`${entry.id} ${entry.start_at} ${entry.progress}`}
                        entry={entry}
                        companyTimezone={timezone}
                      />
                    ))}
                  </ul>
                </section>
              ),
          )}
        </main>
        <footer className="space-y-4 print:hidden">
          {optionsOpen && data && (
            <div id="display-options" className="grid max-w-3xl items-end gap-3 sm:grid-cols-2">
              <Select
                id="calendar"
                label={texts.slots.calendar}
                value={calendarId}
                onChange={({ target }) => change('calendario', target.value)}
              >
                <option value="">{texts.bookings.all}</option>
                {data.calendars.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </Select>
              <Select
                id="resource"
                label={texts.slots.resource}
                value={resourceId}
                onChange={({ target }) => change('recurso', target.value)}
              >
                <option value="">{texts.bookings.all}</option>
                {data.resources.map((item) => (
                  <option key={item.id} value={item.id}>
                    {resourceLabel(item)}
                  </option>
                ))}
              </Select>
              <div className="sm:col-span-2 sm:max-w-sm">
                <ReadingSettings />
              </div>
              <Checkbox
                label={t.light}
                checked={theme === 'light'}
                onChange={({ target }) => change('fondo', target.checked ? 'claro' : '')}
              />
              {document.fullscreenEnabled && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    // El navegador puede negarlo; la pantalla funciona igual.
                    document.documentElement.requestFullscreen().catch(() => {})
                  }}
                >
                  {t.fullscreen}
                </Button>
              )}
            </div>
          )}
          <div className="text-muted flex flex-wrap items-center gap-x-6">
            <button
              type="button"
              className={LINK}
              aria-expanded={optionsOpen}
              aria-controls={optionsOpen ? 'display-options' : undefined}
              onClick={() => setOptionsOpen(!optionsOpen)}
            >
              {t.options}
            </button>
            <button
              type="button"
              ref={helpButton}
              className={LINK}
              aria-expanded={helpOpen}
              onClick={() => setHelpOpen(!helpOpen)}
            >
              {texts.help.title}
            </button>
            <Link to="/cuenta" className={LINK}>
              {texts.nav.account}
            </Link>
          </div>
        </footer>
      </div>
      {helpOpen && (
        <HelpPanel
          me={me}
          screen="/pantalla"
          onClose={() => {
            flushSync(() => setHelpOpen(false))
            helpButton.current?.focus()
          }}
        />
      )}
    </div>
  )
}
