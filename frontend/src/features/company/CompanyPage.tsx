import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { FormEvent } from 'react'

import { api, type Affected, type Company, type Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Button, Card, Field, RequestError, Select } from '../../shared/ui/controls'
import { AffectedNotice } from '../bookings/AffectedNotice'
import { BOOKINGS_KEY } from '../bookings/bookings'
import { AppearanceCard } from '../branding/AppearanceCard'
import { BRANDING_KEY } from '../branding/branding'
import { SESSION_KEY } from '../session/session'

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
  const timezones = [
    ...new Set([me.company.timezone, ...Intl.supportedValuesOf('timeZone')]),
  ].toSorted()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    const data = new FormData(event.currentTarget)
    save.mutate({ name: String(data.get('name')), timezone: String(data.get('timezone')) })
  }

  return (
    <div className="space-y-4">
      <Card title={texts.company.title}>
        <form onSubmit={submit} className="max-w-sm space-y-4">
          <Field
            id="name"
            name="name"
            label={texts.company.name}
            defaultValue={me.company.name}
            maxLength={120}
          />
          <Select
            id="timezone"
            name="timezone"
            label={texts.company.timezone}
            hint={texts.company.timezoneHint}
            defaultValue={me.company.timezone}
          >
            {timezones.map((timezone) => (
              <option key={timezone}>{timezone}</option>
            ))}
          </Select>
          <RequestError error={save.error} />
          <p role="status" className="text-ok">
            {save.isSuccess ? texts.common.saved : ''}
          </p>
          <AffectedNotice
            message={!!save.data?.affected && texts.affected.caused(save.data.affected)}
          />
          <Button type="submit" aria-disabled={save.isPending}>
            {save.isPending ? texts.common.saving : texts.common.save}
          </Button>
        </form>
      </Card>
      <AppearanceCard me={me} />
    </div>
  )
}
