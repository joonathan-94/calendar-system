import type { Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { ThemeSelector } from '../../shared/theme/ThemeSelector'
import { Card, Section } from '../../shared/ui/controls'
import { PasswordForm } from './PasswordForm'

export function AccountPage({ me }: { me: Me }) {
  const rows = [
    [texts.account.name, me.user.full_name],
    [texts.account.username, me.user.username],
    [texts.account.role, texts.roles[me.user.role]],
    [texts.account.company, me.company.name],
    [texts.account.version, me.version],
  ]
  return (
    <div className="space-y-4">
      <Card title={texts.account.title}>
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted">{label}</dt>
              <dd className="-mt-2 break-words sm:mt-0">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Section title={texts.theme.label}>
        <div className="flex">
          <ThemeSelector />
        </div>
      </Section>
      <Section title={texts.password.title}>
        <PasswordForm csrf={me.csrf_token} />
      </Section>
    </div>
  )
}
