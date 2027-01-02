import type { FormEvent } from 'react'

import type { Me, SecurityRules } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Button, Field, QueryStatus, RequestError, Saved } from '../../shared/ui/controls'
import { Page, Section } from '../../shared/ui/layout'
import { useRules, useSaveRules } from './security'
import { SessionList } from './SessionList'

const t = texts.security

type Rule = keyof SecurityRules
// Los mismos topes que exige el servidor (DR-52).
const LIMITS: Record<Rule, [number, number]> = {
  password_min_length: [12, 64],
  max_failed_logins: [3, 10],
  lock_minutes: [5, 1440],
  session_idle_minutes: [5, 480],
  session_ttl_hours: [1, 24],
  display_session_days: [1, 90],
}
const GROUPS: [title: string, rules: Rule[]][] = [
  [t.passwords, ['password_min_length', 'max_failed_logins', 'lock_minutes']],
  [t.sessionRules, ['session_idle_minutes', 'session_ttl_hours', 'display_session_days']],
]

function RulesForm({ me, rules }: { me: Me; rules: SecurityRules }) {
  const save = useSaveRules(me)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    const data = new FormData(event.currentTarget)
    save.mutate(
      Object.fromEntries(
        Object.keys(LIMITS).map((rule) => [rule, Number(data.get(rule))]),
      ) as SecurityRules,
    )
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {GROUPS.map(([title, names]) => (
        <Section key={title} title={title}>
          <div className="grid items-start gap-5 sm:grid-cols-2">
            {names.map((name) => (
              <Field
                key={name}
                id={name}
                name={name}
                type="number"
                inputMode="numeric"
                label={t.fields[name]}
                hint={t.limits(...LIMITS[name])}
                min={LIMITS[name][0]}
                max={LIMITS[name][1]}
                defaultValue={rules[name]}
              />
            ))}
          </div>
        </Section>
      ))}
      <p className="text-muted text-sm">{t.applies}</p>
      <RequestError error={save.error} />
      <Saved message={save.isSuccess && t.saved} />
      <Button type="submit" aria-disabled={save.isPending}>
        {save.isPending ? texts.common.saving : t.submit}
      </Button>
    </form>
  )
}

export function SecurityPage({ me }: { me: Me }) {
  const rules = useRules()
  return (
    <Page title={t.title} intro={t.intro} plain>
      <QueryStatus query={rules} skeleton />
      {rules.data && <RulesForm me={me} rules={rules.data} />}
      <Section title={texts.sessions.title} hint={texts.sessions.all}>
        <SessionList me={me} scope="/sessions" />
      </Section>
    </Page>
  )
}
