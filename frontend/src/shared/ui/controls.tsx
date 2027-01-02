import type { ComponentProps, ReactNode } from 'react'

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

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-line bg-surface rounded-xl border p-6 shadow-sm">
      <h1 className="text-xl font-semibold">{title}</h1>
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
