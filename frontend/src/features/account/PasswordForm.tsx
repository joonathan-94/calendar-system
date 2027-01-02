import { useState, type FormEvent } from 'react'

import { ApiError } from '../../shared/api/client'
import { errorText, texts } from '../../shared/i18n/es'
import { Button, ErrorMessage, Field } from '../../shared/ui/controls'
import { useChangePassword } from '../session/session'

export function PasswordForm({ csrf }: { csrf: string }) {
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
      <Field
        id="current"
        name="current"
        type="password"
        label={texts.password.current}
        autoComplete="current-password"
      />
      <Field
        id="next"
        name="next"
        type="password"
        label={texts.password.next}
        hint={texts.password.nextHint}
        autoComplete="new-password"
      />
      <Field
        id="repeat"
        name="repeat"
        type="password"
        label={texts.password.repeat}
        autoComplete="new-password"
      />
      {mismatch && <ErrorMessage>{texts.password.mismatch}</ErrorMessage>}
      {change.error instanceof ApiError && <ErrorMessage>{errorText(change.error)}</ErrorMessage>}
      <p role="status" className="text-ok">
        {change.isSuccess && !mismatch ? texts.password.done : ''}
      </p>
      <Button type="submit" aria-disabled={change.isPending}>
        {change.isPending ? texts.password.submitting : texts.password.submit}
      </Button>
    </form>
  )
}
