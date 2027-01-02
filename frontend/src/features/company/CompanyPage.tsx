import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { FormEvent } from 'react'

import { api, type Affected, type Company, type Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Button, Field, RequestError, Saved } from '../../shared/ui/controls'
import { Page, Section } from '../../shared/ui/layout'
import { TimezoneSelect } from '../../shared/ui/TimezoneSelect'
import { AffectedNotice } from '../bookings/AffectedNotice'
import { BOOKINGS_KEY } from '../bookings/bookings'
import { AppearanceCard } from '../branding/AppearanceCard'
import { BRANDING_KEY } from '../branding/branding'
import { SESSION_KEY } from '../session/session'
import { CalendarDefaultsCard } from './CalendarDefaultsCard'

export function CompanyPage({ me }: { me: Me }) {
  const client = useQueryClient()
  const save = useMutation({
    mutationFn: (body: Company) =>
      api<Company & Affected>('PATCH', '/settings', { body, csrf: me.csrf_token }),
    onSuccess: ({ name, timezone }) => {
      client.setQueryData<Me>(SESSION_KEY, { ...me, company: { name, timezone } })
      void client.invalidateQueries({ queryKey: BOOKINGS_KEY })
      void client.invalidateQueries({ queryKey: BRANDING_KEY })
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    const data = new FormData(event.currentTarget)
    save.mutate({ name: String(data.get('name')), timezone: String(data.get('timezone')) })
  }

  return (
    <Page title={texts.company.title} intro={texts.company.intro} plain>
      <Section title={texts.company.data}>
        <form onSubmit={submit} className="max-w-sm space-y-4">
          <Field
            id="name"
            name="name"
            label={texts.company.name}
            defaultValue={me.company.name}
            maxLength={120}
          />
          <TimezoneSelect
            id="timezone"
            name="timezone"
            label={texts.company.timezone}
            hint={texts.company.timezoneHint}
            current={me.company.timezone}
          />
          <RequestError error={save.error} />
          <Saved message={save.isSuccess && texts.common.saved} />
          <AffectedNotice
            message={!!save.data?.affected && texts.affected.caused(save.data.affected)}
          />
          <Button type="submit" aria-disabled={save.isPending}>
            {save.isPending ? texts.common.saving : texts.common.save}
          </Button>
        </form>
      </Section>
      <CalendarDefaultsCard me={me} />
      <AppearanceCard me={me} />
    </Page>
  )
}
