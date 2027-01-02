import type { ReactNode } from 'react'
import { Link, NavLink, Navigate, Route, Routes } from 'react-router'

import { AccountPage } from '../features/account/AccountPage'
import { PasswordForm } from '../features/account/PasswordForm'
import { CompanyPage } from '../features/company/CompanyPage'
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
  return (
    <>
      <header className="border-line bg-surface border-b">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 p-4">
          <span className="font-semibold break-words">{me?.company.name ?? texts.appName}</span>
          {me && <UserMenu me={me} />}
          {me === null && <ThemeSelector />}
        </div>
      </header>
      <main className="mx-auto max-w-3xl p-4">{children}</main>
    </>
  )
}

function SessionRoutes() {
  const session = useSession()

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
  return (
    <Layout me={me}>
      <Routes>
        {/* Hasta que exista la agenda, la cuenta es la página de inicio. */}
        {['/', '/login'].map((path) => (
          <Route key={path} path={path} element={<Navigate to="/cuenta" replace />} />
        ))}
        <Route path="/cuenta" element={<AccountPage me={me} />} />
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
      <Route path="*" element={<SessionRoutes />} />
    </Routes>
  )
}
