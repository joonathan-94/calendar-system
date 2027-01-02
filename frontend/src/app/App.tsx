import { Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useMatch } from 'react-router'

import { PasswordForm } from '../features/account/PasswordForm'
import { useApplyBranding } from '../features/branding/branding'
import { LoginPage } from '../features/session/LoginPage'
import { useSession } from '../features/session/session'
import type { Me } from '../shared/api/client'
import { texts } from '../shared/i18n/es'
import { Button, ButtonLink, ErrorMessage } from '../shared/ui/controls'
import { Page } from '../shared/ui/layout'
import { Layout, PageSkeleton } from './Layout'
import { homeFor } from './navigation'
import {
  AccountPage,
  AffectedPage,
  AgendaPage,
  BlocksPage,
  BookingPage,
  BookingsPage,
  CalendarsPage,
  CompanyPage,
  DisplayPage,
  HelpPage,
  HomePage,
  NewBookingPage,
  ReportsPage,
  ResourcesPage,
  StatusPage,
  UsersPage,
  RolesPage,
  SecurityPage,
  ActivityPage,
  preloadAllowed,
} from './pages'

function NotFound() {
  return (
    <Page title={texts.notFound.title}>
      <div className="space-y-4">
        <p>{texts.notFound.hint}</p>
        <ButtonLink to="/">{texts.notFound.back}</ButtonLink>
      </div>
    </Page>
  )
}

function HelpRoute() {
  const session = useSession()
  const me = session.data ?? null
  return (
    <Layout me={session.isPending ? undefined : me}>
      {session.isPending ? <PageSkeleton /> : <HelpPage me={me} />}
    </Layout>
  )
}

/** Solo existen las pantallas que la persona puede abrir; el servidor lo valida igualmente. */
function Screens({ me }: { me: Me }) {
  const can = (permission: Me['permissions'][number]) => me.permissions.includes(permission)
  return (
    <Routes>
      {['/', '/login'].map((path) => (
        <Route key={path} path={path} element={<Navigate to={homeFor(me)} replace />} />
      ))}
      <Route path="/cuenta" element={<AccountPage me={me} />} />
      {can('bookings.read_own') && (
        <>
          <Route path="/reservas" element={<BookingsPage me={me} />} />
          <Route path="/reservas/:id" element={<BookingPage me={me} />} />
        </>
      )}
      {can('bookings.read_all') && (
        <>
          <Route path="/inicio" element={<HomePage me={me} />} />
          <Route path="/agenda" element={<AgendaPage me={me} />} />
          <Route path="/reservas/afectadas" element={<AffectedPage me={me} />} />
        </>
      )}
      {can('bookings.create') && (
        <Route path="/reservas/nueva" element={<NewBookingPage me={me} />} />
      )}
      {can('reports.read') && <Route path="/reportes" element={<ReportsPage me={me} />} />}
      {can('catalog.manage') && (
        <Route path="/admin/calendarios" element={<CalendarsPage me={me} />} />
      )}
      {can('availability.manage') && (
        <>
          <Route path="/admin/recursos" element={<ResourcesPage me={me} />} />
          <Route path="/admin/bloqueos" element={<BlocksPage me={me} />} />
        </>
      )}
      {can('users.manage') && <Route path="/admin/usuarios" element={<UsersPage me={me} />} />}
      {can('users.manage') && <Route path="/admin/roles" element={<RolesPage me={me} />} />}
      {can('users.manage') && <Route path="/admin/actividad" element={<ActivityPage me={me} />} />}
      {can('settings.manage') && (
        <Route path="/admin/seguridad" element={<SecurityPage me={me} />} />
      )}
      {can('settings.manage') && <Route path="/admin/empresa" element={<CompanyPage me={me} />} />}
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

function SessionRoutes() {
  const session = useSession()
  const { pathname } = useLocation()
  const onDisplay = useMatch('/pantalla') !== null
  const me = session.data

  useEffect(() => {
    if (me && !me.user.must_change_password) return preloadAllowed(me)
  }, [me])

  if (session.isPending) {
    return (
      <Layout>
        <PageSkeleton />
      </Layout>
    )
  }
  if (session.isError && !me) {
    return (
      <Layout me={null}>
        <Page title={texts.status.title}>
          <div className="space-y-4">
            <ErrorMessage>{texts.status.error}</ErrorMessage>
            <Button onClick={() => void session.refetch()}>{texts.retry}</Button>
          </div>
        </Page>
      </Layout>
    )
  }
  if (!me) {
    return (
      <Layout me={null} bare={pathname === '/login'}>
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
        <Page title={texts.password.requiredTitle} intro={texts.password.requiredHint}>
          <PasswordForm csrf={me.csrf_token} minLength={me.password_min_length} />
        </Page>
      </Layout>
    )
  }
  if (onDisplay && me.permissions.includes('display.read')) {
    // Sin cabecera ni menú.
    return (
      <Suspense fallback={null}>
        <DisplayPage me={me} />
      </Suspense>
    )
  }
  return (
    <Layout me={me} wide={pathname === '/agenda'}>
      <Screens me={me} />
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
