import { useState, type ComponentProps, type KeyboardEvent, type ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'

import { ApiError } from '../api/client'
import { errorText, texts } from '../i18n/es'
import { Icon, type IconName } from './Icon'

const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const LOOKS: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent shadow-card enabled:hover:bg-accent-strong',
  secondary: 'border border-edge bg-surface shadow-card hover:border-control hover:bg-bg',
  ghost: 'hover:bg-hover',
  danger: 'bg-danger text-surface shadow-card',
}

/** 44 px de alto al tocar; con mouse basta un poco menos (docs/09 §5). */
export const buttonLook = (variant: Variant) =>
  `pressable inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-4 font-semibold disabled:opacity-50 aria-disabled:opacity-80 pointer-fine:min-h-10 ${LOOKS[variant]} ${focus}`

export function Button({
  variant = 'primary',
  icon,
  children,
  ...props
}: ComponentProps<'button'> & { variant?: Variant; icon?: IconName }) {
  return (
    <button type="button" {...props} className={buttonLook(variant)}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  )
}

/** Solo un icono: el nombre se lee en voz alta y aparece al pasar el cursor. */
export function IconButton({
  icon,
  label,
  className = '',
  ...props
}: ComponentProps<'button'> & { icon: IconName; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={`pressable hover:bg-hover inline-flex size-11 shrink-0 items-center justify-center rounded-[10px] disabled:opacity-50 pointer-fine:size-10 ${focus} ${className}`}
    >
      <Icon name={icon} />
    </button>
  )
}

/** Va a otra pantalla: es un enlace, así que también se abre en otra pestaña. */
export function ButtonLink({
  variant = 'primary',
  icon,
  children,
  ...props
}: LinkProps & { variant?: Variant; icon?: IconName; children: ReactNode }) {
  const look = buttonLook(variant).replace('enabled:hover', 'hover')
  return (
    <Link {...props} className={look}>
      {icon && <Icon name={icon} />}
      {children}
    </Link>
  )
}

/** Descarga un archivo del servidor, con aspecto de botón secundario. */
export function DownloadLink({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} download className={buttonLook('secondary')}>
      <Icon name="download" />
      {children}
    </a>
  )
}

const control = `border-control bg-surface min-h-11 w-full rounded-[10px] border px-3 text-base transition-colors hover:border-text disabled:opacity-60 disabled:hover:border-control pointer-fine:min-h-10 pointer-fine:text-[0.9375rem] ${focus}`

/** Etiqueta, control y explicación. `quiet`: la etiqueta solo se lee en voz alta. */
function Labelled({
  id,
  label,
  hint,
  quiet = false,
  children,
}: {
  id: string
  label: string
  hint?: string
  quiet?: boolean
  children: ReactNode
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={quiet ? 'sr-only' : 'mb-1.5 block text-sm font-semibold'}>
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="text-muted mt-1.5 text-sm">
          {hint}
        </p>
      )}
    </div>
  )
}

type Labels = { label: string; hint?: string; id: string; quiet?: boolean }

export function Field({ label, hint, id, quiet, ...props }: ComponentProps<'input'> & Labels) {
  const input = (
    <input
      id={id}
      required
      aria-describedby={hint ? `${id}-hint` : undefined}
      {...props}
      className={`${control} ${props.type === 'search' ? 'pl-10' : ''}`}
    />
  )
  return (
    <Labelled id={id} label={label} hint={hint} quiet={quiet}>
      {props.type === 'search' ? (
        <div className="relative">
          <span className="text-muted pointer-events-none absolute inset-y-0 left-3 flex items-center">
            <Icon name="search" />
          </span>
          {input}
        </div>
      ) : (
        input
      )}
    </Labelled>
  )
}

/** Permite ver lo escrito y avisa si las mayúsculas están bloqueadas. */
export function PasswordField({
  label,
  hint,
  id,
  ...props
}: Omit<ComponentProps<'input'>, 'type'> & Labels) {
  const [shown, setShown] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const watch = (event: KeyboardEvent) => setCapsLock(event.getModifierState('CapsLock'))
  return (
    <Labelled id={id} label={label} hint={hint}>
      <div className="relative">
        <input
          id={id}
          required
          aria-describedby={hint ? `${id}-hint` : undefined}
          {...props}
          type={shown ? 'text' : 'password'}
          autoCapitalize="none"
          spellCheck={false}
          onKeyDown={watch}
          onKeyUp={watch}
          onBlur={() => setCapsLock(false)}
          className={`${control} pr-12`}
        />
        <div className="absolute inset-y-0 right-0 flex items-center">
          <IconButton
            icon={shown ? 'hide' : 'show'}
            label={shown ? texts.password.hide : texts.password.show}
            className="text-muted"
            onClick={() => setShown(!shown)}
          />
        </div>
      </div>
      <p role="status" className="text-warn text-sm">
        {capsLock && texts.password.capsLock}
      </p>
    </Labelled>
  )
}

export function Select({
  label,
  hint,
  id,
  quiet,
  children,
  ...props
}: ComponentProps<'select'> & Labels) {
  return (
    <Labelled id={id} label={label} hint={hint} quiet={quiet}>
      <div className="relative">
        <select
          id={id}
          aria-describedby={hint ? `${id}-hint` : undefined}
          {...props}
          className={`${control} appearance-none pr-10 text-ellipsis`}
        >
          {children}
        </select>
        <span className="text-muted pointer-events-none absolute inset-y-0 right-3 flex items-center">
          <Icon name="down" className="size-4" />
        </span>
      </div>
    </Labelled>
  )
}

export function TextArea({
  label,
  hint,
  id,
  quiet,
  ...props
}: ComponentProps<'textarea'> & Labels) {
  return (
    <Labelled id={id} label={label} hint={hint} quiet={quiet}>
      <textarea
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...props}
        className={`${control} py-2`}
      />
    </Labelled>
  )
}

export function Checkbox({ label, ...props }: ComponentProps<'input'> & { label: string }) {
  return (
    <label className="hover:bg-hover -mx-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-[10px] px-2 py-1 pointer-fine:min-h-10">
      <input type="checkbox" {...props} className={`accent-accent size-5 shrink-0 ${focus}`} />
      <span className="min-w-0 break-words">{label}</span>
    </label>
  )
}

/** Opciones unidas: se ve cuál está elegida entre todas. */
export function Segment({
  pressed,
  children,
  ...props
}: ComponentProps<'button'> & { pressed: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      {...props}
      className={`pressable text-muted hover:text-text aria-pressed:bg-selected aria-pressed:text-text aria-pressed:shadow-card min-h-10 rounded-lg px-3 font-semibold sm:px-4 pointer-fine:min-h-9 ${focus}`}
    >
      {children}
    </button>
  )
}

export const segments = 'bg-hover inline-flex rounded-[11px] p-0.5'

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
        <p role="status" className={skeleton ? 'sr-only' : 'skeleton text-muted'}>
          {texts.loading}
        </p>
        {skeleton && <Skeleton />}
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

export function Skeleton({ rows = 3, className = 'h-20' }: { rows?: number; className?: string }) {
  return Array.from({ length: rows }, (_, row) => (
    <div key={row} aria-hidden="true" className={`skeleton bg-hover rounded-xl ${className}`} />
  ))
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

export function ErrorMessage({ children }: { children: string }) {
  return (
    <p role="alert" className="fade-in text-danger flex gap-2 font-medium">
      <Icon name="alert" className="mt-0.5 size-5" />
      <span className="min-w-0">{children}</span>
    </p>
  )
}

/** Confirma un cambio sin salir de la pantalla. */
export function Saved({ message }: { message: string | false }) {
  // La región existe siempre: así el aviso se anuncia al aparecer.
  return (
    <p role="status" className="text-ok font-medium">
      {message && (
        <span className="fade-in flex items-center gap-2">
          <Icon name="check" />
          {message}
        </span>
      )}
    </p>
  )
}

/** Botones al pie de un formulario. */
export function Actions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-3">{children}</div>
}
