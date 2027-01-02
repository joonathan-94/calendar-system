import { useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useMatch } from 'react-router'

import { AccountPage } from '../features/account/AccountPage'
import { PasswordForm } from '../features/account/PasswordForm'
import { AgendaPage } from '../features/agenda/AgendaPage'
import { AffectedPage } from '../features/bookings/AffectedPage'
import { BookingPage } from '../features/bookings/BookingPage'
import { BookingsPage } from '../features/bookings/BookingsPage'
import { NewBookingPage } from '../features/bookings/NewBookingPage'
import { BrandName } from '../features/branding/BrandName'
import { useApplyBranding } from '../features/branding/branding'
import { BlocksPage } from '../features/blocks/BlocksPage'
import { CalendarsPage } from '../features/catalog/CalendarsPage'
import { ResourcesPage } from '../features/catalog/ResourcesPage'
import { CompanyPage } from '../features/company/CompanyPage'
import { DisplayPage } from '../features/display/DisplayPage'
import { HelpPage } from '../features/help/HelpPage'
import { HelpPanel } from '../features/help/HelpPanel'
import { LoginPage } from '../features/session/LoginPage'
import { useLogout, useSession } from '../features/session/session'
import { StatusPage } from '../features/status/StatusPage'
import { UsersPage } from '../features/users/UsersPage'
import type { Me } from '../shared/api/client'
import { texts } from '../shared/i18n/es'
import { ThemeSelector } from '../shared/theme/ThemeSelector'
import { Button, Card, ErrorMessage, RequestError } from '../shared/ui/controls'

function NotFound() {
  return (
    <Card title={texts.notFound.title}>
      <Link to="/" className="text-accent inline-flex min-h-11 items-center underline">
        {texts.notFound.back}
      </Link>
    </Card>
  )
}

function UserMenu({ me }: { me: Me }) {
  const logout = useLogout(me.csrf_token)
  const can = (permission: Me['permissions'][number]) => me.permissions.includes(permission)
  const link = (to: string, label: string) => (
    <NavLink
      to={to}
      className="focus-visible:outline-accent inline-flex min-h-11 items-center underline-offset-4 hover:underline focus-visible:outline-2 aria-[current=page]:font-semibold aria-[current=page]:underline"
    >
      {label}
    </NavLink>
  )
  return (
    <nav aria-label={texts.nav.main} className="flex flex-wrap items-center gap-3">
      {!me.user.must_change_password && (
        <>
          {can('bookings.read_all') && link('/agenda', texts.nav.agenda)}
          {can('bookings.read_own') && link('/reservas', texts.nav.bookings)}
          {can('display.read') && link('/pantalla', texts.nav.display)}
          {can('catalog.manage') && link('/admin/calendarios', texts.nav.calendars)}
          {can('availability.manage') && link('/admin/recursos', texts.nav.resources)}
          {can('availability.manage') && link('/admin/bloqueos', texts.nav.blocks)}
          {can('users.manage') && link('/admin/usuarios', texts.nav.users)}
          {can('settings.manage') && link('/admin/empresa', texts.nav.company)}
          {link('/cuenta', texts.nav.account)}
        </>
      )}
      <Button variant="secondary" onClick={() => logout.mutate()}>
        {texts.nav.logout}
      </Button>
      <RequestError error={logout.error} />
    </nav>
  )
}

/** Sin `me` la sesión aún se está consultando; null significa que no hay sesión. */
function Layout({ me, children }: { me?: Me | null; children: ReactNode }) {
  const { pathname } = useLocation()
  const [helpOpen, setHelpOpen] = useState(false)
  const helpButton = useRef<HTMLButtonElement>(null)
  const main = useRef<HTMLElement>(null)
  const shown = useRef(pathname)
  useEffect(() => {
    if (shown.current === pathname) return
    shown.current = pathname
    // Si el botón que llevó a otra pantalla desapareció, el teclado sigue desde el contenido.
    if (document.activeElement === document.body) main.current?.focus()
  }, [pathname])
  const closeHelp = () => {
    // Mientras la ventana está abierta la página no puede recibir el foco.
    flushSync(() => setHelpOpen(false))
    helpButton.current?.focus()
  }

  return (
    <>
      <a
        href="#contenido"
        onClick={(event) => {
          event.preventDefault()
          main.current?.focus()
        }}
        className="bg-surface text-accent focus:outline-accent sr-only underline focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-lg focus:p-3 focus:outline-2"
      >
        {texts.nav.skip}
      </a>
      <header className="border-line bg-surface border-b print:hidden">
        <div className={`space-y-3 p-4 ${me ? '' : 'mx-auto max-w-3xl'}`}>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <BrandName company={me?.company.name} />
            </div>
            <Button
              variant="secondary"
              ref={helpButton}
              aria-expanded={helpOpen}
              onClick={() => (helpOpen ? closeHelp() : setHelpOpen(true))}
            >
              <span aria-hidden="true">? </span>
              {texts.help.title}
            </Button>
          </div>
          {me && <UserMenu me={me} />}
          {me === null && (
            <div className="flex">
              <ThemeSelector />
            </div>
          )}
        </div>
      </header>
      <div className="overflow-x-clip lg:flex">
        <main
          id="contenido"
          ref={main}
          tabIndex={-1}
          // La agenda aprovecha todo el ancho para sus columnas.
          className={`mx-auto w-full min-w-0 p-4 outline-none ${pathname === '/agenda' ? '' : 'max-w-3xl'}`}
        >
          {children}
        </main>
        {helpOpen && <HelpPanel me={me ?? null} screen={pathname} onClose={closeHelp} />}
      </div>
    </>
  )
}

function HelpRoute() {
  const session = useSession()
  const me = session.data ?? null
  return (
    <Layout me={session.isPending ? undefined : me}>
      {session.isPending ? <p role="status">{texts.loading}</p> : <HelpPage me={me} />}
    </Layout>
  )
}

function SessionRoutes() {
  const session = useSession()
  const onDisplay = useMatch('/pantalla') !== null

  if (session.isPending) {
    return (
      <Layout>
        <p role="status">{texts.loading}</p>
      </Layout>
    )
  }
  if (session.isError && !session.data) {
    return (
      <Layout me={null}>
        <Card title={texts.status.title}>
          <div className="space-y-4">
            <ErrorMessage>{texts.status.error}</ErrorMessage>
            <Button onClick={() => void session.refetch()}>{texts.retry}</Button>
          </div>
        </Card>
      </Layout>
    )
  }

  const me = session.data
  if (!me) {
    return (
      <Layout me={null}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Layout>
    )
  }
  if (me.user.must_change_password) {
    return (
      <Layout me={me}>
        <Card title={texts.password.requiredTitle}>
          <p className="mb-4">{texts.password.requiredHint}</p>
          <PasswordForm csrf={me.csrf_token} />
        </Card>
      </Layout>
    )
  }
  const home = me.permissions.includes('bookings.read_all')
    ? '/agenda'
    : me.permissions.includes('bookings.read_own')
      ? '/reservas'
      : me.permissions.includes('display.read')
        ? '/pantalla'
        : '/cuenta'
  if (onDisplay && me.permissions.includes('display.read')) {
    // Sin cabecera ni menú.
    return (
      <Routes>
        <Route path="/pantalla" element={<DisplayPage me={me} />} />
      </Routes>
    )
  }
  return (
    <Layout me={me}>
      <Routes>
        {['/', '/login'].map((path) => (
          <Route key={path} path={path} element={<Navigate to={home} replace />} />
        ))}
        <Route path="/cuenta" element={<AccountPage me={me} />} />
        {me.permissions.includes('bookings.read_own') && (
          <>
            <Route path="/reservas" element={<BookingsPage me={me} />} />
            <Route path="/reservas/:id" element={<BookingPage me={me} />} />
          </>
        )}
        {me.permissions.includes('bookings.read_all') && (
          <>
            <Route path="/agenda" element={<AgendaPage me={me} />} />
            <Route path="/reservas/afectadas" element={<AffectedPage />} />
          </>
        )}
        {me.permissions.includes('bookings.create') && (
          <Route path="/reservas/nueva" element={<NewBookingPage me={me} />} />
        )}
        {me.permissions.includes('catalog.manage') && (
          <Route path="/admin/calendarios" element={<CalendarsPage me={me} />} />
        )}
        {me.permissions.includes('availability.manage') && (
          <Route path="/admin/recursos" element={<ResourcesPage me={me} />} />
        )}
        {me.permissions.includes('availability.manage') && (
          <Route path="/admin/bloqueos" element={<BlocksPage me={me} />} />
        )}
        {me.permissions.includes('users.manage') && (
          <Route path="/admin/usuarios" element={<UsersPage me={me} />} />
        )}
        {me.permissions.includes('settings.manage') && (
          <Route path="/admin/empresa" element={<CompanyPage me={me} />} />
        )}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  )
}

export function App() {
  useApplyBranding()
  return (
    <Routes>
      <Route
        path="/estado"
        element={
          <Layout me={null}>
            <StatusPage />
          </Layout>
        }
      />
      <Route path="/ayuda/:slug?" element={<HelpRoute />} />
      <Route path="*" element={<SessionRoutes />} />
    </Routes>
  )
}
