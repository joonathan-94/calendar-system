import { useState, type FormEvent } from 'react'

import { texts } from '../../shared/i18n/es'
import { Button, ErrorMessage, PasswordField, RequestError, Saved } from '../../shared/ui/controls'
import { useChangePassword } from '../session/session'

export function PasswordForm({ csrf, minLength }: { csrf: string; minLength: number }) {
  const change = useChangePassword(csrf)
  const [mismatch, setMismatch] = useState(false)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (change.isPending) return
    const form = event.currentTarget
    const data = new FormData(form)
    const next = String(data.get('next'))
    const differs = next !== data.get('repeat')
    setMismatch(differs)
    if (differs) {
      change.reset()
      return
    }
    change.mutate(
      { current_password: String(data.get('current')), new_password: next },
      { onSuccess: () => form.reset() },
    )
  }

  return (
    <form onSubmit={submit} className="max-w-sm space-y-4">
      <PasswordField
        id="current"
        name="current"
        label={texts.password.current}
        autoComplete="current-password"
      />
      <PasswordField
        id="next"
        name="next"
        label={texts.password.next}
        hint={texts.password.nextHint(minLength)}
        autoComplete="new-password"
      />
      <PasswordField
        id="repeat"
        name="repeat"
        label={texts.password.repeat}
        autoComplete="new-password"
      />
      {mismatch && <ErrorMessage>{texts.password.mismatch}</ErrorMessage>}
      <RequestError error={change.error} />
      <Saved message={change.isSuccess && !mismatch && texts.password.done} />
      <Button type="submit" aria-disabled={change.isPending}>
        {change.isPending ? texts.password.submitting : texts.password.submit}
      </Button>
    </form>
  )
}
