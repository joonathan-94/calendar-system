import { useEffect, useState, type FormEvent } from 'react'

import { texts } from '../../shared/i18n/es'
import { Button, Field, PasswordField, RequestError } from '../../shared/ui/controls'
import { usePageTitle } from '../../shared/ui/title'
import { BrandMark } from '../branding/BrandMark'
import { BrandName } from '../branding/BrandName'
import { useBranding } from '../branding/branding'
import { DayPanel } from './DayPanel'
import { useLogin } from './session'

const t = texts.login

export function LoginPage() {
  const login = useLogin()
  const branding = useBranding()
  const [attempt, setAttempt] = useState(0)
  usePageTitle(t.title)
  useEffect(() => {
    // Tras un error lo habitual es corregir la contraseña.
    if (attempt > 0) document.getElementById('password')?.focus()
  }, [attempt])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (login.isPending) return
    const data = new FormData(event.currentTarget)
    login.mutate(
      { username: String(data.get('username')), password: String(data.get('password')) },
      { onError: () => setAttempt(attempt + 1) },
    )
  }

  const hasLogo = Boolean(branding?.logo_light_url ?? branding?.logo_dark_url)
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.15fr_1fr]">
      <DayPanel />
      <div className="bg-surface flex flex-col justify-center px-5 py-20 sm:px-10">
        <div className="enter mx-auto w-full max-w-sm">
          <div className="mb-10 flex items-center gap-3 text-lg">
            {!hasLogo && <BrandMark className="size-11" />}
            <BrandName />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">{t.title}</h1>
          <p className="text-muted mt-2 break-words whitespace-pre-line">
            {branding?.login_message ?? t.welcome}
          </p>
          <form onSubmit={submit} className="mt-8 space-y-5">
            <Field
              id="username"
              name="username"
              autoFocus
              autoCapitalize="none"
              spellCheck={false}
              label={t.username}
              autoComplete="username"
            />
            <PasswordField
              id="password"
              name="password"
              label={t.password}
              autoComplete="current-password"
            />
            <RequestError error={login.error} />
            <div className="grid pt-1">
              <Button type="submit" aria-disabled={login.isPending}>
                {login.isPending ? t.submitting : t.submit}
              </Button>
            </div>
          </form>
          <p className="text-muted mt-8 text-sm">{t.help}</p>
        </div>
      </div>
    </div>
  )
}
