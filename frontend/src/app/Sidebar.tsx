import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router'

import { BrandMark } from '../features/branding/BrandMark'
import { BrandName } from '../features/branding/BrandName'
import { useBranding } from '../features/branding/branding'
import type { Me } from '../shared/api/client'
import { texts } from '../shared/i18n/es'
import { Icon, type IconName } from '../shared/ui/Icon'
import { IconButton } from '../shared/ui/controls'
import { menuFor } from './navigation'
import { preloadPage } from './pages'
import { ReadingMenu } from './ReadingMenu'
import { UserMenu } from './UserMenu'

const t = texts.nav
const ROW =
  'focus-visible:outline-accent flex min-h-11 items-center gap-3 rounded-[10px] px-3 font-medium focus-visible:outline-2 pointer-fine:min-h-10'

type Tip = { label: string; top: number; left: number }
type ShowTip = (tip: Tip | null) => void

/** Con el menú achicado, el nombre aparece al lado del icono al apuntarlo o enfocarlo. */
const tipOn = (label: string, show: ShowTip) => {
  const open = ({ currentTarget }: { currentTarget: HTMLElement }) => {
    const box = currentTarget.getBoundingClientRect()
    show({ label, top: box.top + box.height / 2, left: box.right + 10 })
  }
  const close = () => show(null)
  return { onPointerEnter: open, onFocus: open, onPointerLeave: close, onBlur: close }
}

function Row({ icon, label, collapsed }: { icon: IconName; label: string; collapsed: boolean }) {
  return (
    <>
      <Icon name={icon} />
      <span className={collapsed ? 'sr-only' : 'fade-in truncate'}>{label}</span>
    </>
  )
}

/** Los enlaces del menú; los comparten el menú lateral y el cajón del teléfono. */
function MenuLinks({
  me,
  collapsed = false,
  showTip = () => {},
  onNavigate,
}: {
  me: Me
  collapsed?: boolean
  showTip?: ShowTip
  onNavigate?: () => void
}) {
  return (
    <nav aria-label={t.main} className="space-y-5">
      {menuFor(me).map(({ title, items }) => (
        <div key={title}>
          <p
            className={`text-muted px-3 pb-1.5 text-xs font-semibold ${collapsed ? 'sr-only' : ''}`}
          >
            {title}
          </p>
          <ul className="space-y-0.5">
            {items.map(({ to, label, icon }) => (
              <li
                key={to}
                {...(collapsed && tipOn(label, showTip))}
                // Al apuntar un enlace su pantalla ya empieza a bajar.
                onPointerOver={() => preloadPage(to)}
              >
                <NavLink
                  to={to}
                  onClick={onNavigate}
                  className={`${ROW} text-muted hover:bg-hover hover:text-text aria-[current=page]:bg-accent-soft aria-[current=page]:text-text aria-[current=page]:[&>svg]:text-accent aria-[current=page]:font-semibold ${collapsed ? 'justify-center' : ''}`}
                >
                  <Row icon={icon} label={label} collapsed={collapsed} />
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

/** Logo de la empresa, o su icono y su nombre. */
export function Brand({ me, collapsed = false }: { me: Me; collapsed?: boolean }) {
  const branding = useBranding()
  const hasLogo = Boolean(branding?.logo_light_url ?? branding?.logo_dark_url)
  return (
    <Link
      to="/"
      className="focus-visible:outline-accent flex min-h-11 min-w-0 items-center gap-3 rounded-[10px] focus-visible:outline-2"
    >
      {(collapsed || !hasLogo) && <BrandMark company={me.company.name} />}
      {collapsed ? (
        <span className="sr-only">{me.company.name}</span>
      ) : (
        <span className="line-clamp-2 min-w-0 leading-tight @max-[7rem]:sr-only">
          <BrandName company={me.company.name} />
        </span>
      )}
    </Link>
  )
}

export function Sidebar({
  me,
  collapsed,
  onCollapse,
  help,
}: {
  me: Me
  collapsed: boolean
  onCollapse: (collapsed: boolean) => void
  help: ReactNode
}) {
  const [tip, setTip] = useState<Tip | null>(null)
  const label = collapsed ? t.expand : t.collapse
  return (
    <aside
      className={`sidebar border-line bg-surface sticky top-0 z-30 flex h-dvh shrink-0 flex-col border-r print:hidden ${collapsed ? 'w-18' : 'w-64'}`}
    >
      <div className={`p-4 ${collapsed ? 'flex justify-center' : ''}`}>
        <Brand me={me} collapsed={collapsed} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2" onScroll={() => setTip(null)}>
        <MenuLinks me={me} collapsed={collapsed} showTip={setTip} />
      </div>
      <div className="border-line space-y-0.5 border-t p-3">
        <div {...(collapsed && tipOn(texts.reading.title, setTip))} onClick={() => setTip(null)}>
          <ReadingMenu
            showLabel={!collapsed}
            placement="bottom-full left-0 mb-2 origin-bottom-left"
            className={`${ROW} text-muted hover:bg-hover hover:text-text w-full ${collapsed ? 'justify-center' : ''}`}
          />
        </div>
        <div {...(collapsed && tipOn(texts.help.title, setTip))}>{help}</div>
        <button
          type="button"
          aria-expanded={!collapsed}
          {...(collapsed && tipOn(label, setTip))}
          onClick={() => {
            setTip(null)
            onCollapse(!collapsed)
          }}
          className={`${ROW} text-muted hover:bg-hover hover:text-text w-full ${collapsed ? 'justify-center' : ''}`}
        >
          <Row icon={collapsed ? 'expand' : 'collapse'} label={label} collapsed={collapsed} />
        </button>
        <UserMenu
          me={me}
          compact={collapsed}
          placement="bottom-full left-0 mb-2 origin-bottom-left"
        />
      </div>
      {tip && (
        <span
          aria-hidden="true"
          style={{ top: tip.top, left: tip.left }}
          className="fade-in bg-text text-bg shadow-pop pointer-events-none fixed z-50 -translate-y-1/2 rounded-lg px-2.5 py-1 text-sm font-semibold whitespace-nowrap"
        >
          {tip.label}
        </span>
      )}
    </aside>
  )
}

export function HelpButton({
  collapsed,
  open,
  onClick,
}: {
  collapsed: boolean
  open: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      data-help
      aria-expanded={open}
      onClick={onClick}
      className={`${ROW} text-muted hover:bg-hover hover:text-text w-full ${collapsed ? 'justify-center' : ''}`}
    >
      <Row icon="help" label={texts.help.title} collapsed={collapsed} />
    </button>
  )
}

/** En el teléfono el menú es un cajón: cubre la página y se cierra al elegir. */
export function Drawer({ me, onClose }: { me: Me; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={t.main}
      onClose={() => !dialog.current?.open && onClose()}
      // El fondo oscuro es el propio diálogo fuera de su caja.
      onClick={({ target }) => target === dialog.current && onClose()}
      className="drawer bg-surface text-text shadow-pop m-0 h-dvh max-h-none w-72 max-w-[85vw] overflow-y-auto backdrop:bg-black/45"
    >
      <div className="min-h-full p-3">
        <div className="mb-4 flex items-center justify-between gap-2 pl-1">
          <Brand me={me} />
          <IconButton icon="close" label={t.close} onClick={onClose} />
        </div>
        <MenuLinks me={me} onNavigate={onClose} />
      </div>
    </dialog>
  )
}
