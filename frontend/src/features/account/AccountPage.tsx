import { useEffect } from 'react'
import { useLocation } from 'react-router'

import type { Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { ReadingSettings } from '../../shared/theme/ReadingSettings'
import { ThemeSelector } from '../../shared/theme/ThemeSelector'
import { Avatar, Page, Section } from '../../shared/ui/layout'
import { SessionList } from '../security/SessionList'
import { roleName } from '../users/roleName'
import { PasswordForm } from './PasswordForm'

const t = texts.account

export function AccountPage({ me }: { me: Me }) {
  const { hash, key } = useLocation()
  useEffect(() => {
    // Desde «Cambiar contraseña» del menú se llega directo al formulario.
    if (hash === '#contrasena') document.getElementById('current')?.focus()
  }, [hash, key])

  const rows = [
    [t.username, me.user.username],
    [t.role, roleName(me.user)],
    [t.company, me.company.name],
    [t.version, me.version],
  ]
  return (
    <Page title={t.title} plain>
      <Section title={t.profile}>
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={me.user.full_name} className="size-16 text-xl" />
          <div className="min-w-0">
            <p className="text-xl font-bold break-words">{me.user.full_name}</p>
            <p className="text-muted">{texts.roleHints[me.user.role]}</p>
          </div>
        </div>
        <dl className="border-line mt-5 grid gap-4 border-t pt-5 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-muted text-sm">{label}</dt>
              <dd className="font-medium break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section title={texts.password.title} hint={texts.password.hint} id="contrasena">
        <PasswordForm csrf={me.csrf_token} minLength={me.password_min_length} />
      </Section>
      <Section title={texts.sessions.title} hint={texts.sessions.own}>
        <SessionList me={me} scope="/auth/sessions" />
      </Section>
      <Section title={texts.theme.label} hint={texts.theme.hint}>
        <div className="max-w-xs">
          <ThemeSelector />
        </div>
      </Section>
      <Section title={texts.reading.title}>
        <div className="max-w-sm">
          <ReadingSettings />
        </div>
      </Section>
    </Page>
  )
}
