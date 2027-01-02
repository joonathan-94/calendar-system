import type { ComponentProps, ReactNode } from 'react'

import { ApiError } from '../api/client'
import { errorText, texts } from '../i18n/es'
import { usePageTitle } from './title'

const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

const buttonLook = (variant: 'primary' | 'secondary') =>
  `pressable min-h-11 rounded-lg px-4 font-medium ${variant === 'primary' ? 'bg-accent text-on-accent' : 'border border-control bg-surface'} ${focus}`

export function Button({
  variant = 'primary',
  ...props
}: ComponentProps<'button'> & { variant?: 'primary' | 'secondary' }) {
  return <button type="button" {...props} className={buttonLook(variant)} />
}

/** Descarga un archivo del servidor, con aspecto de botón secundario. */
export function DownloadLink({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} download className={`inline-flex items-center ${buttonLook('secondary')}`}>
      {children}
    </a>
  )
}

export function Field({
  label,
  hint,
  id,
  ...props
}: ComponentProps<'input'> & { label: string; hint?: string; id: string }) {
  return (
    <div>
      <label htmlFor={id} className="block font-medium">
        {label}
      </label>
      <input
        id={id}
        required
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...props}
        className={`border-control bg-surface mt-1 min-h-11 w-full rounded-lg border px-3 ${focus}`}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-muted mt-1 text-sm">
          {hint}
        </p>
      )}
    </div>
  )
}

export function Select({
  label,
  hint,
  id,
  children,
  ...props
}: ComponentProps<'select'> & { label: string; hint?: string; id: string }) {
  return (
    <div>
      <label htmlFor={id} className="block font-medium">
        {label}
      </label>
      <select
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...props}
        className={`border-control bg-surface mt-1 min-h-11 w-full rounded-lg border px-3 ${focus}`}
      >
        {children}
      </select>
      {hint && (
        <p id={`${id}-hint`} className="text-muted mt-1 text-sm">
          {hint}
        </p>
      )}
    </div>
  )
}

export function TextArea({
  label,
  hint,
  id,
  ...props
}: ComponentProps<'textarea'> & { label: string; hint?: string; id: string }) {
  return (
    <div>
      <label htmlFor={id} className="block font-medium">
        {label}
      </label>
      <textarea
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...props}
        className={`border-control bg-surface mt-1 w-full rounded-lg border px-3 py-2 ${focus}`}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-muted mt-1 text-sm">
          {hint}
        </p>
      )}
    </div>
  )
}

export function Checkbox({ label, ...props }: ComponentProps<'input'> & { label: string }) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" {...props} className="accent-accent size-5 shrink-0" />
      <span className="min-w-0 break-words">{label}</span>
    </label>
  )
}

/** Carga o error de una consulta; nada cuando ya hay datos. */
export function QueryStatus({
  query,
  skeleton = false,
}: {
  query: { data: unknown; error: Error | null; refetch: () => unknown }
  /** Anticipa la forma de una lista mientras llega. */
  skeleton?: boolean
}) {
  if (query.data !== undefined) return null
  if (!query.error) {
    return (
      <div className="space-y-3">
        <p role="status">{texts.loading}</p>
        {skeleton &&
          [0, 1, 2].map((row) => (
            <div key={row} aria-hidden="true" className="skeleton bg-bg h-24 rounded-lg" />
          ))}
      </div>
    )
  }
  return (
    <div className="space-y-4">
      <RequestError error={query.error} />
      <Button variant="secondary" onClick={() => void query.refetch()}>
        {texts.retry}
      </Button>
    </div>
  )
}

/** Muestra el error de una petición, o nada. */
export function RequestError({ error }: { error: Error | null }) {
  if (!error) return null
  return (
    <ErrorMessage>
      {errorText(error instanceof ApiError ? error : { code: 'UNKNOWN', title: '' })}
    </ErrorMessage>
  )
}

const focusElement = (element: HTMLElement | null) => element?.focus()

/** `focusTitle` lleva el foco al título cuando la tarjeta reemplaza a otra vista. */
export function Card({
  title,
  pageTitle = title,
  focusTitle = false,
  children,
}: {
  title: string
  /** Para la pestaña, si el título muestra datos de una persona. */
  pageTitle?: string
  focusTitle?: boolean
  children: ReactNode
}) {
  usePageTitle(pageTitle)
  return (
    <section className="border-line bg-surface rounded-xl border p-6 shadow-sm">
      <h1
        tabIndex={focusTitle ? -1 : undefined}
        ref={focusTitle ? focusElement : undefined}
        className="text-xl font-semibold outline-none"
      >
        {title}
      </h1>
      <div className="mt-4">{children}</div>
    </section>
  )
}

/** Tarjeta secundaria de una página que ya tiene su título. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-line bg-surface rounded-xl border p-6 shadow-sm">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

export function ErrorMessage({ children }: { children: string }) {
  return (
    <p role="alert" className="text-danger flex gap-2">
      <span aria-hidden="true" className="font-bold">
        !
      </span>
      {children}
    </p>
  )
}
