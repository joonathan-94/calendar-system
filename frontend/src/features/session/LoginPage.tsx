import type { FormEvent } from 'react'

import { ApiError } from '../../shared/api/client'
import { errorText, texts } from '../../shared/i18n/es'
import { Button, Card, ErrorMessage, Field } from '../../shared/ui/controls'
import { useLogin } from './session'

export function LoginPage() {
  const login = useLogin()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (login.isPending) return
    const data = new FormData(event.currentTarget)
    login.mutate({ email: String(data.get('email')), password: String(data.get('password')) })
  }

  return (
    <div className="mx-auto max-w-sm">
      <Card title={texts.login.title}>
        <form onSubmit={submit} className="space-y-4">
          <Field
            id="email"
            name="email"
            type="email"
            label={texts.login.email}
            autoComplete="username"
          />
          <Field
            id="password"
            name="password"
            type="password"
            label={texts.login.password}
            autoComplete="current-password"
          />
          {login.error instanceof ApiError && <ErrorMessage>{errorText(login.error)}</ErrorMessage>}
          <Button type="submit" aria-disabled={login.isPending}>
            {login.isPending ? texts.login.submitting : texts.login.submit}
          </Button>
        </form>
        <p className="text-muted mt-6 text-sm">{texts.login.help}</p>
      </Card>
    </div>
  )
}
