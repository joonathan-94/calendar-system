import type { FormEvent } from 'react'

import { texts } from '../../shared/i18n/es'
import { Button, Card, RequestError, Field } from '../../shared/ui/controls'
import { useBranding } from '../branding/branding'
import { useLogin } from './session'

export function LoginPage() {
  const login = useLogin()
  const message = useBranding()?.login_message

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (login.isPending) return
    const data = new FormData(event.currentTarget)
    login.mutate({ username: String(data.get('username')), password: String(data.get('password')) })
  }

  return (
    <div className="mx-auto max-w-sm">
      <Card title={texts.login.title}>
        {message && <p className="mb-4 break-words whitespace-pre-line">{message}</p>}
        <form onSubmit={submit} className="space-y-4">
          <Field
            id="username"
            name="username"
            autoCapitalize="none"
            spellCheck={false}
            label={texts.login.username}
            autoComplete="username"
          />
          <Field
            id="password"
            name="password"
            type="password"
            label={texts.login.password}
            autoComplete="current-password"
          />
          <RequestError error={login.error} />
          <Button type="submit" aria-disabled={login.isPending}>
            {login.isPending ? texts.login.submitting : texts.login.submit}
          </Button>
        </form>
        <p className="text-muted mt-6 text-sm">{texts.login.help}</p>
      </Card>
    </div>
  )
}
