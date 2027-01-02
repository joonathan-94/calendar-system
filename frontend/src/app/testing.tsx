import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { vi } from 'vitest'

import type { Branding, Me } from '../shared/api/client'
import { loadReading } from '../shared/theme/reading'
import { loadTheme } from '../shared/theme/theme'
import { App } from './App'
import { createQueryClient } from './queryClient'

// Un servidor simulado para las pruebas de la aplicación completa.
export const me: Me = {
  user: {
    id: '00000000-0000-0000-0000-000000000001',
    username: 'ana.ficticio',
    full_name: 'Ana Ficticia',
    role: 'operator',
    role_name: null,
    must_change_password: false,
  },
  permissions: ['bookings.create'],
  company: { name: 'Empresa Ficticia', timezone: 'America/Santiago' },
  version: '0.1.0',
  csrf_token: 'token-csrf',
  password_min_length: 12,
}
export const branding: Branding = {
  name: 'Empresa Ficticia',
  accent_color: null,
  default_theme: 'system',
  login_message: null,
  logo_light_url: null,
  logo_dark_url: null,
  icon_url: null,
}
export const problem = (status: number, code: string, title = '') =>
  Response.json({ status, code, title }, { status })

type Handler = (init?: RequestInit) => Response
export let routes: Record<string, Handler>

export function renderApp(path = '/') {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

/** Antes de cada prueba: sesión iniciada, sin nada guardado en el navegador. */
export function startApp() {
  localStorage.clear()
  loadTheme()
  loadReading()
  delete document.documentElement.dataset.theme
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  routes = {
    'GET /api/v1/auth/me': () => Response.json(me),
    'GET /api/v1/branding': () => Response.json(branding),
    'GET /health/ready': () => Response.json({ status: 'ok' }),
    'GET /api/v1/auth/sessions': () => Response.json({ items: [] }),
    'GET /api/v1/calendar-defaults': () =>
      Response.json({
        block_minutes: 30,
        buffer_minutes: 0,
        max_blocks: 1,
        change_window_minutes: 1440,
        min_notice_minutes: 0,
        max_advance_days: 90,
        allow_no_show: true,
        day_flow_enabled: true,
        show_subject_on_display: false,
      }),
  }
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const handler = routes[`${init?.method ?? 'GET'} ${url}`]
      return handler ? Promise.resolve(handler(init)) : Promise.reject(new TypeError(url))
    }),
  )
}
