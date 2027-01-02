import { useIsFetching, useIsMutating } from '@tanstack/react-query'
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Link, useLocation, useNavigationType } from 'react-router'

import { BrandMark } from '../features/branding/BrandMark'
import { BrandName } from '../features/branding/BrandName'
import type { Me } from '../shared/api/client'
import { texts } from '../shared/i18n/es'
import { ThemeSelector } from '../shared/theme/ThemeSelector'
import { IconButton, Skeleton } from '../shared/ui/controls'
import { useMediaQuery } from '../shared/ui/media'
import { Toaster } from '../shared/ui/toast'
import { ErrorBoundary } from './ErrorBoundary'
import { HelpPanel } from './pages'
import { ReadingMenu } from './ReadingMenu'
import { Brand, Drawer, HelpButton, Sidebar } from './Sidebar'
import { UserMenu } from './UserMenu'

/** Desde aquí cabe un menú al costado. */
const SIDEBAR_QUERY = '(width >= 48rem)'
const ROOMY_QUERY = '(width >= 80rem)'
const SIDEBAR_KEY = 'cs-sidebar'

/** Achicado o no, según lo que la persona eligió; si no ha elegido, según el ancho. */
function useCollapsed(): [boolean, (collapsed: boolean) => void] {
  const roomy = useMediaQuery(ROOMY_QUERY)
  const [chosen, setChosen] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY)
    } catch {
      return null
    }
  })
  function choose(collapsed: boolean) {
    const value = collapsed ? 'collapsed' : 'expanded'
    setChosen(value)
    try {
      localStorage.setItem(SIDEBAR_KEY, value)
    } catch {
      // Sin almacenamiento, la elección vale para esta visita.
    }
  }
  return [chosen ? chosen === 'collapsed' : !roomy, choose]
}

/** Una línea arriba mientras el servidor responde; si es rápido, no alcanza a verse. */
function LoadingBar() {
  const busy = useIsFetching() + useIsMutating() > 0
  if (!busy) return null
  return (
    <div
      aria-hidden="true"
      className="loading-bar pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden print:hidden"
    />
  )
}

export function PageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      <p role="status" className="sr-only">
        {texts.loading}
      </p>
      <Skeleton rows={1} className="h-9 max-w-60" />
      <Skeleton rows={1} className="h-80" />
    </div>
  )
}

/** Sin `me` la sesión aún se está consultando; null significa que no hay sesión. */
export function Layout({
  me,
  bare = false,
  wide = false,
  children,
}: {
  me?: Me | null
  /** La pantalla de ingreso ocupa todo: solo quedan la ayuda y el tema. */
  bare?: boolean
  /** Aprovecha el alto y el ancho completos. */
  wide?: boolean
  children: ReactNode
}) {
  const { pathname } = useLocation()
  const navigation = useNavigationType()
  const [helpOpen, setHelpOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const sidebar = useMediaQuery(SIDEBAR_QUERY)
  const [collapsed, setCollapsed] = useCollapsed()
  const main = useRef<HTMLElement>(null)
  const shown = useRef(pathname)
  useEffect(() => {
    if (shown.current === pathname) return
    shown.current = pathname
    // Al volver atrás, el navegador recupera la posición por su cuenta.
    if (navigation !== 'POP') window.scrollTo(0, 0)
    // Si el botón que llevó a otra pantalla desapareció, el teclado sigue desde el contenido.
    if (document.activeElement === document.body) main.current?.focus()
  }, [pathname, navigation])
  const closeHelp = () => {
    // Mientras la ventana está abierta la página no puede recibir el foco.
    flushSync(() => setHelpOpen(false))
    document.querySelector<HTMLElement>('[data-help]')?.focus()
  }
  const toggleHelp = () => (helpOpen ? closeHelp() : setHelpOpen(true))
  const helpIcon = (
    <IconButton
      icon="help"
      label={texts.help.title}
      data-help
      aria-expanded={helpOpen}
      onClick={toggleHelp}
    />
  )

  const reading = (
    <ReadingMenu
      placement="top-full right-2 mt-2 origin-top-right sm:right-0"
      className="pressable hover:bg-hover focus-visible:outline-accent inline-flex size-11 shrink-0 items-center justify-center rounded-[10px] focus-visible:outline-2 pointer-fine:size-10"
    />
  )

  return (
    <>
      <a
        href="#contenido"
        onClick={(event) => {
          event.preventDefault()
          main.current?.focus()
        }}
        className="bg-raised text-accent focus:outline-accent sr-only underline focus:not-sr-only focus:fixed focus:top-0 focus:left-0 focus:z-50 focus:m-2 focus:rounded-lg focus:p-3 focus:outline-2"
      >
        {texts.nav.skip}
      </a>
      <LoadingBar />
      <div className="flex min-h-dvh">
        {me && sidebar && (
          <Sidebar
            me={me}
            collapsed={collapsed}
            onCollapse={setCollapsed}
            help={<HelpButton collapsed={collapsed} open={helpOpen} onClick={toggleHelp} />}
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          {me && !sidebar && (
            <header className="border-line bg-surface sticky top-0 z-30 flex items-center gap-1 border-b px-2 py-1.5 print:hidden">
              <IconButton
                icon="menu"
                label={texts.nav.open}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(true)}
              />
              <div className="@container min-w-0 flex-1">
                <Brand me={me} />
              </div>
              {reading}
              {helpIcon}
              <UserMenu me={me} compact placement="top-full right-0 mt-2 origin-top-right" />
            </header>
          )}
          {!me && (
            <header
              className={`flex items-center justify-between gap-3 p-4 print:hidden ${bare ? 'absolute inset-x-0 top-0 z-10' : 'relative'}`}
            >
              {bare ? (
                <span />
              ) : (
                <Link
                  to="/"
                  className="focus-visible:outline-accent flex min-h-11 min-w-0 items-center gap-3 rounded-[10px] focus-visible:outline-2"
                >
                  <BrandMark />
                  <BrandName />
                </Link>
              )}
              {me === null && (
                <div className="flex items-center gap-1 sm:gap-2">
                  {reading}
                  {helpIcon}
                  <ThemeSelector compact />
                </div>
              )}
            </header>
          )}
          <div className="flex-1 overflow-x-clip lg:flex">
            <main
              id="contenido"
              ref={main}
              tabIndex={-1}
              className={`w-full min-w-0 outline-none ${bare ? '' : wide ? 'p-4 lg:px-6' : 'p-4 pb-16 sm:p-6 sm:pb-16 lg:p-8'}`}
            >
              {/* Al cambiar de pantalla se olvida la falla de la anterior. */}
              <ErrorBoundary key={pathname}>
                <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
              </ErrorBoundary>
            </main>
            {helpOpen && (
              <Suspense fallback={null}>
                <HelpPanel me={me ?? null} screen={pathname} onClose={closeHelp} />
              </Suspense>
            )}
          </div>
        </div>
      </div>
      {me && menuOpen && !sidebar && <Drawer me={me} onClose={() => setMenuOpen(false)} />}
      <Toaster />
    </>
  )
}
