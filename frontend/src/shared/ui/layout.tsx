import type { ReactNode } from 'react'

import { Icon, type IconName } from './Icon'
import { usePageTitle } from './title'

const focusElement = (element: HTMLElement | null) => element?.focus()

const PANEL = 'border-line bg-surface shadow-card min-w-0 rounded-2xl border'
const WIDTHS = { form: 'max-w-6xl', list: 'max-w-6xl', full: '' }

/**
 * Una pantalla: título, explicación y acciones arriba; el contenido en un panel.
 * `focusTitle` lleva el foco al título cuando reemplaza a otra vista.
 */
export function Page({
  title,
  pageTitle = title,
  intro,
  actions,
  width = 'form',
  plain = false,
  focusTitle = false,
  children,
}: {
  title: string
  /** Para la pestaña, si el título muestra datos de una persona. */
  pageTitle?: string
  intro?: string
  actions?: ReactNode
  width?: keyof typeof WIDTHS
  /** El contenido trae sus propios paneles. */
  plain?: boolean
  focusTitle?: boolean
  children: ReactNode
}) {
  usePageTitle(pageTitle)
  return (
    <section className={`enter mx-auto w-full space-y-5 ${WIDTHS[width]}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1
            tabIndex={focusTitle ? -1 : undefined}
            ref={focusTitle ? focusElement : undefined}
            className="text-2xl leading-tight font-bold tracking-tight break-words outline-none"
          >
            {title}
          </h1>
          {intro && <p className="text-muted mt-1 max-w-prose">{intro}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2 print:hidden">{actions}</div>}
      </div>
      {/* Un formulario ancho se lee mal; su título queda donde el de las demás pantallas. */}
      <div className={`space-y-5 ${width === 'form' ? 'max-w-3xl' : ''}`}>
        {plain ? children : <Panel>{children}</Panel>}
      </div>
    </section>
  )
}

/** Panel sin título propio. */
export function Panel({
  children,
  className = 'p-4 sm:p-6',
}: {
  children: ReactNode
  className?: string
}) {
  return <div className={`${PANEL} ${className}`}>{children}</div>
}

/** Panel con su propio título dentro de una pantalla. */
export function Section({
  title,
  hint,
  actions,
  id,
  className = '',
  children,
}: {
  title: string
  hint?: string
  actions?: ReactNode
  id?: string
  className?: string
  children: ReactNode
}) {
  return (
    <section id={id} className={`${PANEL} scroll-mt-20 p-4 sm:p-6 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-bold">{title}</h2>
          {hint && <p className="text-muted text-sm">{hint}</p>}
        </div>
        {actions && <div className="-my-2 -mr-2 shrink-0 print:hidden">{actions}</div>}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}

/** Cuando no hay nada que mostrar: qué falta y cómo seguir. */
export function Empty({
  icon,
  children,
  action,
}: {
  icon: IconName
  children: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <span className="bg-accent-soft text-accent rounded-2xl p-3">
        <Icon name={icon} className="size-7" />
      </span>
      <p className="text-muted max-w-sm text-balance">{children}</p>
      {action}
    </div>
  )
}

export function Badge({
  children,
  tone = 'plain',
}: {
  children: ReactNode
  tone?: 'plain' | 'warn'
}) {
  const look = tone === 'warn' ? 'bg-warn-soft text-warn' : 'bg-hover text-muted'
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${look}`}
    >
      {children}
    </span>
  )
}

/** Iniciales: el nombre completo siempre está al lado o en el botón. */
export function Avatar({
  name,
  className = 'size-9 text-sm',
}: {
  name: string
  className?: string
}) {
  const words = name.trim().split(/\s+/)
  const initials = [words[0], words.length > 1 ? words.at(-1) : '']
    .map((word) => word?.charAt(0) ?? '')
    .join('')
  return (
    <span
      aria-hidden="true"
      className={`bg-accent text-on-accent inline-flex shrink-0 items-center justify-center rounded-full font-bold uppercase ${className}`}
    >
      {initials}
    </span>
  )
}
