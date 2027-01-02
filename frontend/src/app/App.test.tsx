import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Me } from '../shared/api/client'
import { errorText, texts } from '../shared/i18n/es'
import { STORAGE_KEY } from '../shared/theme/theme'
import { App } from './App'

const me: Me = {
  user: {
    id: '00000000-0000-0000-0000-000000000001',
    email: 'ana@example.com',
    full_name: 'Ana Ficticia',
    role: 'operator',
    must_change_password: false,
  },
  permissions: ['bookings.create'],
  company: { name: 'Empresa Ficticia', timezone: 'America/Santiago' },
  version: '0.1.0',
  csrf_token: 'token-csrf',
}
const problem = (status: number, code: string, title = '') =>
  Response.json({ status, code, title }, { status })

type Handler = (init?: RequestInit) => Response
let routes: Record<string, Handler>

function renderApp(path = '/') {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function fillLogin() {
  await userEvent.type(await screen.findByLabelText(texts.login.email), 'ana@example.com')
  await userEvent.type(screen.getByLabelText(texts.login.password), 'una clave cualquiera')
  await userEvent.click(screen.getByRole('button', { name: texts.login.submit }))
}

async function fillPassword(next: string, repeat = next) {
  await userEvent.type(await screen.findByLabelText(texts.password.current), 'actual')
  await userEvent.type(screen.getByLabelText(texts.password.next), next)
  await userEvent.type(screen.getByLabelText(texts.password.repeat), repeat)
  await userEvent.click(screen.getByRole('button', { name: texts.password.submit }))
}

beforeEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  routes = {
    'GET /api/v1/auth/me': () => Response.json(me),
    'GET /health/ready': () => Response.json({ status: 'ok' }),
  }
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const handler = routes[`${init?.method ?? 'GET'} ${url}`]
      return handler ? Promise.resolve(handler(init)) : Promise.reject(new TypeError(url))
    }),
  )
})

describe('ingreso', () => {
  beforeEach(() => {
    routes['GET /api/v1/auth/me'] = () => problem(401, 'UNAUTHENTICATED')
  })

  it('ingresa y muestra la cuenta', async () => {
    routes['POST /api/v1/auth/login'] = () => Response.json(me)
    renderApp()
    await fillLogin()

    expect(await screen.findByText('Ana Ficticia')).toBeInTheDocument()
    expect(screen.getByText(texts.roles.operator)).toBeInTheDocument()
  })

  it('informa credenciales incorrectas y conserva el correo', async () => {
    routes['POST /api/v1/auth/login'] = () => problem(401, 'INVALID_CREDENTIALS')
    renderApp()
    await fillLogin()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      errorText({ code: 'INVALID_CREDENTIALS', title: '' }),
    )
    expect(screen.getByLabelText(texts.login.email)).toHaveValue('ana@example.com')
  })

  it('informa la falta de conexión', async () => {
    renderApp()
    await fillLogin()

    expect(await screen.findByRole('alert')).toHaveTextContent('No hay conexión')
  })
})

describe('con sesión', () => {
  it('obliga a cambiar una contraseña temporal', async () => {
    let current: Me = { ...me, user: { ...me.user, must_change_password: true } }
    routes['GET /api/v1/auth/me'] = () => Response.json(current)
    routes['POST /api/v1/auth/password'] = (init) => {
      expect(new Headers(init?.headers).get('X-CSRF-Token')).toBe('token-csrf')
      current = me
      return new Response(null, { status: 204 })
    }
    renderApp('/cuenta')

    expect(
      await screen.findByRole('heading', { name: texts.password.requiredTitle }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: texts.nav.account })).not.toBeInTheDocument()
    await fillPassword('una frase larga 77')

    expect(await screen.findByRole('heading', { name: texts.account.title })).toBeInTheDocument()
  })

  it('no envía contraseñas que no coinciden', async () => {
    renderApp()
    await fillPassword('una frase larga 77', 'otra')

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.password.mismatch)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('explica por qué se rechaza una contraseña', async () => {
    routes['POST /api/v1/auth/password'] = () =>
      problem(422, 'PASSWORD_REJECTED', 'Es demasiado común; elija otra')
    renderApp()
    await fillPassword('contraseña123')

    expect(await screen.findByRole('alert')).toHaveTextContent('Es demasiado común')
  })

  it('vuelve al ingreso si la sesión venció', async () => {
    routes['POST /api/v1/auth/password'] = () => problem(401, 'UNAUTHENTICATED')
    renderApp()
    await fillPassword('una frase larga 77')

    expect(await screen.findByRole('heading', { name: texts.login.title })).toBeInTheDocument()
  })

  it('cierra la sesión', async () => {
    routes['POST /api/v1/auth/logout'] = () => new Response(null, { status: 204 })
    renderApp()
    await userEvent.click(await screen.findByRole('button', { name: texts.nav.logout }))

    expect(await screen.findByRole('heading', { name: texts.login.title })).toBeInTheDocument()
  })

  it('informa una ruta inexistente', async () => {
    renderApp('/nada')

    expect(await screen.findByRole('heading', { name: texts.notFound.title })).toBeInTheDocument()
  })
})

describe('estado del servicio', () => {
  it('muestra el error y permite reintentar', async () => {
    routes['GET /health/ready'] = () => problem(503, 'NOT_READY')
    renderApp('/estado')
    const retry = await screen.findByRole('button', { name: texts.retry })

    routes['GET /health/ready'] = () => Response.json({ status: 'ok' })
    await userEvent.click(retry)

    expect(await screen.findByText(texts.status.ready)).toBeInTheDocument()
  })

  it('ofrece reintentar si no se puede consultar la sesión', async () => {
    routes['GET /api/v1/auth/me'] = () => problem(500, 'INTERNAL_ERROR')
    renderApp()

    expect(await screen.findByRole('button', { name: texts.retry })).toBeInTheDocument()
  })
})

describe('tema', () => {
  it('aplica y recuerda el tema elegido', async () => {
    renderApp()
    const group = within(await screen.findByRole('group', { name: texts.theme.label }))
    expect(group.getByRole('radio', { name: texts.theme.system })).toBeChecked()

    await userEvent.click(group.getByRole('radio', { name: texts.theme.dark }))

    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('dark')
  })
})
