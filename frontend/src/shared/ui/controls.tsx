import type { ComponentProps, ReactNode } from 'react'

import { ApiError } from '../api/client'
import { errorText } from '../i18n/es'

const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

export function Button({
  variant = 'primary',
  ...props
}: ComponentProps<'button'> & { variant?: 'primary' | 'secondary' }) {
  const look =
    variant === 'primary' ? 'bg-accent text-on-accent' : 'border border-control bg-surface'
  return (
    <button
      type="button"
      {...props}
      className={`min-h-11 rounded-lg px-4 font-medium ${look} ${focus}`}
    />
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
  focusTitle = false,
  children,
}: {
  title: string
  focusTitle?: boolean
  children: ReactNode
}) {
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
