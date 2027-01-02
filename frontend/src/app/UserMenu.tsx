import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

import { useLogout } from '../features/session/session'
import type { Me } from '../shared/api/client'
import { texts } from '../shared/i18n/es'
import { ThemeSelector } from '../shared/theme/ThemeSelector'
import { RequestError } from '../shared/ui/controls'
import { Icon } from '../shared/ui/Icon'
import { Avatar } from '../shared/ui/layout'

const t = texts.nav
const ITEM =
  'hover:bg-hover focus-visible:outline-accent flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left font-medium focus-visible:outline-2 pointer-fine:min-h-10'

/** Cuenta, contraseña, tema y salida, siempre en el mismo lugar. */
export function UserMenu({
  me,
  compact,
  placement,
}: {
  me: Me
  /** Solo las iniciales. */
  compact: boolean
  placement: string
}) {
  const logout = useLogout(me.csrf_token)
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const closeOutside = ({ target }: Event) => {
      if (!root.current?.contains(target as Node)) setOpen(false)
    }
    const closeOnEscape = ({ key }: KeyboardEvent) => {
      if (key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  const close = () => setOpen(false)
  const role = texts.roles[me.user.role]
  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        title={compact ? me.user.full_name : undefined}
        onClick={() => setOpen(!open)}
        className={`pressable hover:bg-hover focus-visible:outline-accent flex min-h-11 items-center gap-3 rounded-xl text-left focus-visible:outline-2 ${compact ? 'justify-center p-1' : 'w-full p-2'}`}
      >
        <Avatar name={me.user.full_name} />
        <span className="sr-only">{t.user}</span>{' '}
        {compact && <span className="sr-only">{me.user.full_name}</span>}
        {!compact && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate leading-tight font-semibold">
                {me.user.full_name}
              </span>
              <span className="text-muted block truncate text-sm">{role}</span>
            </span>
            <Icon name="down" className={`text-muted size-4 ${open ? '' : 'rotate-180'}`} />
          </>
        )}
      </button>
      {open && (
        <div
          className={`pop bg-raised border-line shadow-pop absolute z-40 w-72 max-w-[calc(100vw-2rem)] space-y-1 rounded-2xl border p-2 ${placement}`}
        >
          <div className="px-3 py-2">
            <p className="font-semibold break-words">{me.user.full_name}</p>
            <p className="text-muted text-sm break-all">
              {me.user.username} · {role}
            </p>
          </div>
          {!me.user.must_change_password && (
            <div className="border-line border-t pt-1">
              <Link to="/cuenta" onClick={close} className={ITEM}>
                <Icon name="user" className="text-muted size-5" />
                {t.account}
              </Link>
              <Link to="/cuenta#contrasena" onClick={close} className={ITEM}>
                <Icon name="key" className="text-muted size-5" />
                {t.changePassword}
              </Link>
            </div>
          )}
          <div className="border-line border-y px-3 py-3">
            <p aria-hidden="true" className="text-muted mb-2 text-sm font-medium">
              {texts.theme.label}
            </p>
            <ThemeSelector />
          </div>
          <button type="button" onClick={() => logout.mutate()} className={ITEM}>
            <Icon name="logout" className="text-muted size-5" />
            {t.logout}
          </button>
          <RequestError error={logout.error} />
        </div>
      )}
    </div>
  )
}
