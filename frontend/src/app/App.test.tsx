import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  Agenda,
  AvailabilityBlock,
  Booking,
  Branding,
  BrandingSettings,
  Calendar,
  CalendarField,
  Display,
  FieldInput,
  Me,
  Resource,
  Slot,
  Template,
  User,
  WeeklyWindow,
} from '../shared/api/client'
import { errorText, texts } from '../shared/i18n/es'
import { BRAND_STORAGE_KEY, STORAGE_KEY, loadTheme } from '../shared/theme/theme'
import { App } from './App'
import { createQueryClient } from './queryClient'

const me: Me = {
  user: {
    id: '00000000-0000-0000-0000-000000000001',
    username: 'ana.ficticio',
    full_name: 'Ana Ficticia',
    role: 'operator',
    must_change_password: false,
  },
  permissions: ['bookings.create'],
  company: { name: 'Empresa Ficticia', timezone: 'America/Santiago' },
  version: '0.1.0',
  csrf_token: 'token-csrf',
}
const branding: Branding = {
  name: 'Empresa Ficticia',
  accent_color: null,
  default_theme: 'system',
  login_message: null,
  logo_light_url: null,
  logo_dark_url: null,
  icon_url: null,
}
const problem = (status: number, code: string, title = '') =>
  Response.json({ status, code, title }, { status })

type Handler = (init?: RequestInit) => Response
let routes: Record<string, Handler>

function renderApp(path = '/') {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function fillLogin() {
  await userEvent.type(await screen.findByLabelText(texts.login.username), 'ana.ficticio')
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
  loadTheme()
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

  it('informa credenciales incorrectas y conserva el usuario', async () => {
    routes['POST /api/v1/auth/login'] = () => problem(401, 'INVALID_CREDENTIALS')
    renderApp()
    await fillLogin()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      errorText({ code: 'INVALID_CREDENTIALS', title: '' }),
    )
    expect(screen.getByLabelText(texts.login.username)).toHaveValue('ana.ficticio')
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
    expect(fetch).not.toHaveBeenCalledWith('/api/v1/auth/password', expect.anything())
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

describe('ayuda', () => {
  it('abre el artículo de la pantalla, conserva el formulario y devuelve el foco', async () => {
    renderApp('/cuenta')
    const current = await screen.findByLabelText(texts.password.current)
    await userEvent.type(current, 'a medias')
    const help = screen.getByRole('button', { name: texts.help.title })
    await userEvent.click(help)

    expect(
      within(screen.getByRole('dialog')).getByRole('heading', { name: /Mi cuenta/ }),
    ).toHaveFocus()
    await userEvent.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(help).toHaveFocus()
    expect(current).toHaveValue('a medias')
  })

  it('sin sesión ofrece solo la ayuda de acceso', async () => {
    routes['GET /api/v1/auth/me'] = () => problem(401, 'UNAUTHENTICATED')
    renderApp('/ayuda')
    await screen.findByLabelText(texts.help.search)

    expect(within(screen.getByRole('main')).getAllByRole('link')).toHaveLength(2)
    await userEvent.type(screen.getByLabelText(texts.help.search), 'nada parecido')
    expect(screen.getByText(texts.help.empty)).toBeInTheDocument()
  })
})

describe('marca', () => {
  it('se aplica en el ingreso y se recuerda', async () => {
    routes['GET /api/v1/auth/me'] = () => problem(401, 'UNAUTHENTICATED')
    routes['GET /api/v1/branding'] = () =>
      Response.json({
        ...branding,
        accent_color: '#ffff00',
        default_theme: 'dark',
        login_message: 'Hola, equipo',
        logo_light_url: '/logo.png',
      })
    renderApp()

    expect(await screen.findByText('Hola, equipo')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Empresa Ficticia' })).toHaveAttribute(
      'src',
      '/logo.png',
    )
    const root = document.documentElement
    expect(root.dataset.theme).toBe('dark')
    expect(root.style.getPropertyValue('--brand-dark')).toBe('#ffff00')
    expect(root.style.getPropertyValue('--brand-light')).not.toBe('#ffff00')
    expect(document.title).toBe(`${texts.login.title} · Empresa Ficticia`)
    expect(localStorage.getItem(BRAND_STORAGE_KEY)).toContain('#ffff00')
  })

  it('respeta el tema que la persona ya eligió', async () => {
    localStorage.setItem(STORAGE_KEY, 'light')
    loadTheme()
    routes['GET /api/v1/branding'] = () => Response.json({ ...branding, default_theme: 'dark' })
    renderApp()

    expect(await screen.findByRole('radio', { name: texts.theme.light })).toBeChecked()
    await vi.waitFor(() => expect(localStorage.getItem(BRAND_STORAGE_KEY)).toContain('dark'))
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})

describe('administración', () => {
  const admin: Me = {
    ...me,
    user: { ...me.user, role: 'admin' },
    permissions: ['settings.manage', 'users.manage'],
  }
  const luis: User = {
    id: '00000000-0000-0000-0000-000000000002',
    username: 'luis.ficticio',
    full_name: 'Luis Ficticio',
    role: 'operator',
    is_active: true,
    must_change_password: false,
    created_at: '2026-05-11T12:00:00Z',
  }
  const LIST = 'GET /api/v1/users?limit=50&offset=0'
  const body = (init?: RequestInit) => JSON.parse(String(init?.body)) as unknown

  beforeEach(() => {
    routes['GET /api/v1/auth/me'] = () => Response.json(admin)
    routes[LIST] = () => Response.json({ items: [luis], total: 1 })
  })

  it('oculta la administración a quien no tiene permiso', async () => {
    routes['GET /api/v1/auth/me'] = () => Response.json(me)
    renderApp('/admin/usuarios')

    expect(await screen.findByRole('heading', { name: texts.notFound.title })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: texts.nav.users })).not.toBeInTheDocument()
  })

  it('crea un usuario y muestra su contraseña temporal', async () => {
    routes['POST /api/v1/users'] = (init) => {
      expect(body(init)).toEqual({
        username: 'eva.f',
        full_name: 'Eva Ficticia',
        role: 'viewer',
      })
      return Response.json({ user: luis, temporary_password: 'abcd-efgh' }, { status: 201 })
    }
    renderApp('/admin/usuarios')
    await userEvent.click(await screen.findByRole('button', { name: texts.users.create }))
    expect(screen.getByRole('heading', { name: texts.users.createTitle })).toHaveFocus()
    await userEvent.type(screen.getByLabelText(texts.users.name), 'Eva Ficticia')
    expect(screen.getByLabelText(texts.users.username)).toHaveValue('eva.ficticia')
    await userEvent.clear(screen.getByLabelText(texts.users.username))
    await userEvent.type(screen.getByLabelText(texts.users.username), 'Eva.F')
    await userEvent.selectOptions(screen.getByLabelText(texts.users.role), 'viewer')
    await userEvent.click(screen.getByRole('button', { name: texts.users.createSubmit }))

    expect(await screen.findByText('abcd-efgh')).toBeInTheDocument()
  })

  it('desactiva una cuenta y conserva el formulario si se rechaza', async () => {
    const url = `PATCH /api/v1/users/${luis.id}`
    routes[url] = (init) => {
      expect(body(init)).toMatchObject({ is_active: false, role: 'operator' })
      return problem(409, 'LAST_ADMIN')
    }
    renderApp('/admin/usuarios')
    await userEvent.click(await screen.findByRole('button', { name: /Editar Luis/ }))
    await userEvent.click(screen.getByLabelText(texts.users.active))
    await userEvent.click(screen.getByRole('button', { name: texts.common.save }))

    expect(await screen.findByRole('alert')).toHaveTextContent('al menos un administrador')
    expect(screen.getByLabelText(texts.users.active)).not.toBeChecked()
  })

  it('pide confirmación antes de restablecer una contraseña', async () => {
    routes[`POST /api/v1/users/${luis.id}/reset-password`] = () =>
      Response.json({ temporary_password: 'abcd-efgh' })
    renderApp('/admin/usuarios')
    await userEvent.click(await screen.findByRole('button', { name: /Editar Luis/ }))
    await userEvent.click(screen.getByRole('button', { name: texts.users.reset }))
    expect(screen.queryByText('abcd-efgh')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: texts.users.resetSubmit }))

    expect(await screen.findByText('abcd-efgh')).toBeInTheDocument()
  })

  it('actualiza el nombre de la empresa en la cabecera', async () => {
    routes['PATCH /api/v1/settings'] = (init) => Response.json(body(init))
    renderApp('/admin/empresa')
    const name = await screen.findByLabelText(texts.company.name)
    await userEvent.clear(name)
    await userEvent.type(name, 'Nuevo Nombre')
    await userEvent.click(screen.getByRole('button', { name: texts.common.save }))

    expect(await screen.findByText(texts.common.saved)).toBeInTheDocument()
    expect(screen.getByRole('banner')).toHaveTextContent('Nuevo Nombre')
  })

  describe('apariencia', () => {
    const URL = '/api/v1/settings/branding'
    let saved: BrandingSettings
    let calls: string[]

    beforeEach(() => {
      saved = { ...branding, show_logo_on_display: true }
      calls = []
      const change = (call: string, next: (init?: RequestInit) => Partial<BrandingSettings>) => {
        routes[call] = (init) => {
          calls.push(call)
          saved = { ...saved, ...next(init) }
          return Response.json(saved)
        }
      }
      routes[`GET ${URL}`] = () => Response.json(saved)
      change(`PATCH ${URL}`, (init) => body(init) as Partial<BrandingSettings>)
      change(`PUT ${URL}/assets/logo_light`, () => ({ logo_light_url: '/logo.png' }))
      change(`DELETE ${URL}`, () => ({ ...branding, show_logo_on_display: true }))
    })

    const fileInput = () => screen.findByLabelText(/Elegir imagen: Logo para tema claro/)

    it('previsualiza sin guardar y guarda todo junto', async () => {
      renderApp('/admin/empresa')
      await userEvent.upload(await fileInput(), new File(['x'], 'logo.png', { type: 'image/png' }))
      await userEvent.click(screen.getByRole('button', { name: texts.colors.red }))
      await userEvent.type(screen.getByLabelText(texts.branding.message), 'Hola')

      expect(await screen.findAllByRole('img', { name: 'Empresa Ficticia' })).toHaveLength(2)
      expect(calls).toEqual([])

      await userEvent.click(screen.getByRole('button', { name: texts.branding.save }))
      expect(await screen.findByText(texts.common.saved)).toBeInTheDocument()
      expect(calls).toEqual([`PUT ${URL}/assets/logo_light`, `PATCH ${URL}`])
      expect(saved).toMatchObject({ accent_color: '#be123c', login_message: 'Hola' })
    })

    it('conserva dos imágenes elegidas a la vez', async () => {
      renderApp('/admin/empresa')
      const light = await fileInput()
      const dark = screen.getByLabelText(/Elegir imagen: Logo para tema oscuro/)
      const file = (name: string) => new File([name], name, { type: 'image/png' })
      fireEvent.change(light, { target: { files: [file('claro')] } })
      fireEvent.change(dark, { target: { files: [file('oscuro')] } })

      expect(await screen.findAllByRole('button', { name: /^Quitar: Logo/ })).toHaveLength(2)
      const sources = screen
        .getAllByRole('img', { name: 'Empresa Ficticia' })
        .map((image) => image.getAttribute('src'))
      expect(new Set(sources).size).toBe(2)
    })

    it('rechaza archivos que no sirven antes de enviarlos', async () => {
      renderApp('/admin/empresa')
      const input = await fileInput()
      const user = userEvent.setup({ applyAccept: false })
      await user.upload(input, new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }))
      expect(screen.getByRole('alert')).toHaveTextContent(texts.branding.wrongType)

      const heavy = new File([new Uint8Array(512 * 1024 + 1)], 'a.png', { type: 'image/png' })
      await user.upload(input, heavy)
      expect(screen.getByRole('alert')).toHaveTextContent(texts.branding.tooLarge)
    })

    it('restaura después de confirmar', async () => {
      saved.login_message = 'Antiguo'
      renderApp('/admin/empresa')
      await userEvent.click(await screen.findByRole('button', { name: texts.branding.restore }))
      expect(calls).toEqual([])
      await userEvent.click(screen.getByRole('button', { name: texts.branding.restoreSubmit }))

      expect(await screen.findByText(texts.branding.restored)).toHaveFocus()
      expect(screen.getByLabelText(texts.branding.message)).toHaveValue('')
    })
  })

  it('vuelve al ingreso si la sesión venció al consultar', async () => {
    routes[LIST] = () => problem(401, 'UNAUTHENTICATED')
    renderApp('/admin/usuarios')

    expect(await screen.findByRole('heading', { name: texts.login.title })).toBeInTheDocument()
  })
})

describe('pantalla de sala', () => {
  const t = texts.display
  const entry: Display['entries'][number] = {
    id: '00000000-0000-0000-0000-0000000000e1',
    resource_name: 'Box 1',
    resource_location: null,
    timezone: 'America/Santiago',
    start_at: '2026-05-11T09:00:00-04:00',
    end_at: '2026-05-11T09:30:00-04:00',
    progress: 'in_service',
    subject: null,
    details: [{ label: 'Carga', type: 'select', value: 'A granel' }],
  }
  const calendarId = '00000000-0000-0000-0000-0000000000c1'
  const shown: Display = {
    now: '2026-05-11T09:05:30-04:00',
    version: me.version,
    show_logo: false,
    calendars: [{ id: calendarId, name: 'Retiro' }],
    resources: [{ id: '00000000-0000-0000-0000-00000000000a', name: 'Box 1', location: null }],
    entries: [
      entry,
      {
        ...entry,
        id: '00000000-0000-0000-0000-0000000000e2',
        start_at: '2026-05-11T10:00:00-04:00',
        end_at: '2026-05-11T10:30:00-04:00',
        progress: null,
        subject: 'Luna',
      },
    ],
  }

  beforeEach(() => {
    routes['GET /api/v1/auth/me'] = () =>
      Response.json({ ...me, permissions: ['display.read'], user: { ...me.user, role: 'viewer' } })
    routes['GET /api/v1/display'] = () => Response.json(shown)
    routes[`GET /api/v1/display?calendar_id=${calendarId}`] = () =>
      Response.json({ ...shown, entries: [] })
  })

  it('es el inicio de la cuenta de pantalla y usa la hora del servidor', async () => {
    renderApp()
    const now = within((await screen.findByRole('heading', { name: t.now })).closest('section')!)
    const next = within(screen.getByRole('heading', { name: t.next }).closest('section')!)
    expect(screen.getByText('09:05')).toBeInTheDocument()
    expect(now.getByText('Box 1')).toBeInTheDocument()
    expect(now.getByText(texts.attention.inService)).toBeInTheDocument()
    expect(now.getByText('A granel')).toBeInTheDocument()
    expect(next.getByText('Luna')).toBeInTheDocument()
    // Sin menú ni botones para cambiar nada.
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(document.title).toBe(`${t.title} · Empresa Ficticia`)
  })

  it('filtra por calendario y abre su ayuda', async () => {
    renderApp()
    await userEvent.click(await screen.findByRole('button', { name: t.options }))
    await userEvent.selectOptions(screen.getByLabelText(texts.slots.calendar), 'Retiro')
    expect(await screen.findByText(t.empty)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Retiro' })).toBeInTheDocument()
    await userEvent.click(screen.getByLabelText(t.light))
    expect(screen.getByText(t.empty).closest('[data-theme]')).toHaveAttribute('data-theme', 'light')
    await userEvent.click(screen.getByRole('button', { name: texts.help.title }))
    expect(screen.getByText('Usar la pantalla de sala')).toBeInTheDocument()
  })

  it('sin conexión conserva los datos, avisa y se recupera sola', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      renderApp()
      await screen.findByText('Luna')
      delete routes['GET /api/v1/display']
      await vi.advanceTimersByTimeAsync(31_000)
      expect(await screen.findByText(t.offline('09:05'), { exact: false })).toBeInTheDocument()
      expect(screen.getByText('Luna')).toBeInTheDocument()
      routes['GET /api/v1/display'] = () => Response.json({ ...shown, entries: [] })
      await vi.advanceTimersByTimeAsync(31_000)
      expect(await screen.findByText(t.empty)).toBeInTheDocument()
      expect(screen.queryByText(/Sin conexión/)).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('catálogo', () => {
  const box: Resource = {
    id: '00000000-0000-0000-0000-00000000000a',
    name: 'Box 1',
    location: null,
    timezone: null,
    is_active: true,
    has_schedule: false,
  }
  const calendar: Calendar = {
    id: '00000000-0000-0000-0000-00000000000c',
    name: 'Consulta',
    description: null,
    subject_label: null,
    color: 'teal',
    block_minutes: 30,
    slot_step_minutes: 30,
    buffer_minutes: 0,
    max_blocks: 1,
    change_window_minutes: 90,
    min_notice_minutes: 0,
    max_advance_days: 90,
    allow_no_show: true,
    day_flow_enabled: true,
    show_subject_on_display: false,
    is_active: true,
    resource_ids: [box.id],
  }
  const c = texts.calendars
  const body = (init?: RequestInit) => JSON.parse(String(init?.body)) as Record<string, unknown>
  let permissions: Me['permissions']
  let sent: [string, Record<string, unknown>][]
  const record = (call: string, respond: () => Response) => {
    routes[call] = (init) => {
      sent.push([call, body(init)])
      return respond()
    }
  }

  beforeEach(() => {
    permissions = ['catalog.manage', 'catalog.read', 'availability.manage']
    sent = []
    routes['GET /api/v1/auth/me'] = () => Response.json({ ...me, permissions })
    routes['GET /api/v1/calendars?limit=100&offset=0'] = () =>
      Response.json({ items: [calendar], total: 1 })
    routes['GET /api/v1/resources?limit=100&offset=0'] = () =>
      Response.json({ items: [box], total: 1 })
  })

  it('sugiere el paso y no duplica el calendario al reintentar', async () => {
    const link = `PUT /api/v1/calendars/${calendar.id}/resources`
    record('POST /api/v1/calendars', () => Response.json(calendar, { status: 201 }))
    record(`PATCH /api/v1/calendars/${calendar.id}`, () => Response.json(calendar))
    record(link, () => problem(500, 'INTERNAL_ERROR'))
    renderApp('/admin/calendarios')
    await userEvent.click(await screen.findByRole('button', { name: c.create }))
    await userEvent.type(screen.getByLabelText(c.name), 'Consulta')
    await userEvent.clear(screen.getByLabelText(c.buffer))
    await userEvent.type(screen.getByLabelText(c.buffer), '15')
    expect(screen.getByLabelText(c.step)).toHaveValue(45)
    await userEvent.click(await screen.findByLabelText('Box 1'))
    await userEvent.click(screen.getByRole('button', { name: c.createSubmit }))
    await screen.findByRole('alert')

    record(link, () => Response.json(calendar))
    await userEvent.click(screen.getByRole('button', { name: c.createSubmit }))

    expect(await screen.findByRole('button', { name: c.create })).toBeInTheDocument()
    expect(sent.map(([call]) => call.split(' ')[0])).toEqual(['POST', 'PUT', 'PATCH', 'PUT'])
    expect(sent[0]![1]).toMatchObject({ slot_step_minutes: 45, change_window_minutes: 1440 })
    expect(sent[3]![1]).toEqual({ resource_ids: [box.id] })
  })

  it('edita sin alterar lo que no se toca', async () => {
    record(`PATCH /api/v1/calendars/${calendar.id}`, () => Response.json(calendar))
    record(`PUT /api/v1/calendars/${calendar.id}/resources`, () => Response.json(calendar))
    renderApp('/admin/calendarios')
    await userEvent.click(await screen.findByRole('button', { name: /Editar Consulta/ }))
    expect(await screen.findByLabelText('Box 1')).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: texts.common.save }))

    await screen.findByRole('button', { name: c.create })
    const [values, links] = sent.map(([, data]) => data)
    expect({ id: calendar.id, ...values, ...links }).toEqual(calendar)
  })

  it('crea un recurso y continúa con su horario', async () => {
    const url = `/api/v1/resources/${box.id}/availability`
    let windows: WeeklyWindow[] = []
    record('POST /api/v1/resources', () => Response.json(box, { status: 201 }))
    routes[`GET ${url}`] = () => Response.json({ windows })
    routes[`PUT ${url}`] = (init) => {
      windows = body(init).windows as WeeklyWindow[]
      return Response.json({ windows })
    }
    renderApp('/admin/recursos')
    await userEvent.click(await screen.findByRole('button', { name: texts.resources.create }))
    await userEvent.type(screen.getByLabelText(texts.resources.name), 'Box 1')
    await userEvent.click(screen.getByRole('button', { name: texts.resources.createSubmit }))
    expect(sent[0]![1]).toEqual({ name: 'Box 1', location: null, timezone: null })

    await userEvent.click(await screen.findByRole('button', { name: 'Agregar tramo, Lunes' }))
    const end = screen.getByLabelText('Término, Lunes, 1')
    fireEvent.change(end, { target: { value: '08:00' } })
    await userEvent.click(screen.getByRole('button', { name: texts.schedule.save }))
    expect(screen.getByRole('alert')).toHaveTextContent(texts.schedule.order)
    expect(windows).toEqual([])

    fireEvent.change(end, { target: { value: '13:00' } })
    await userEvent.click(screen.getByRole('button', { name: texts.schedule.copy }))
    await userEvent.click(screen.getByRole('button', { name: texts.schedule.save }))
    expect(await screen.findByText(texts.common.saved)).toBeInTheDocument()
    expect(windows).toHaveLength(5)
    expect(windows[4]).toEqual({ weekday: 5, start_minute: 540, end_minute: 780 })
  })

  describe('formulario', () => {
    const url = `/api/v1/calendars/${calendar.id}/fields`
    const plate: CalendarField = {
      id: '00000000-0000-0000-0000-0000000000f1',
      key: 'patente',
      label: 'Patente',
      type: 'text',
      required: true,
      options: null,
      show_in_summary: true,
      visible_on_display: false,
      is_active: true,
    }
    const fields = () => sent.at(-1)![1].fields as FieldInput[]

    it('agrega, ordena y quita campos sin perder los guardados', async () => {
      routes[`GET ${url}`] = () => Response.json({ fields: [plate] })
      const created = { ...plate, id: '00000000-0000-0000-0000-0000000000f2', label: 'Carga' }
      record(`PUT ${url}`, () => Response.json({ fields: [created, plate] }))
      renderApp('/admin/calendarios')
      await userEvent.click(await screen.findByRole('button', { name: 'Formulario Consulta' }))
      const f = texts.fields
      await userEvent.click(await screen.findByRole('button', { name: f.add }))
      const added = within(screen.getByRole('group', { name: f.added }))
      await userEvent.type(added.getByLabelText(f.label), 'Carga')
      await userEvent.selectOptions(screen.getAllByLabelText(f.type)[1]!, 'select')
      await userEvent.type(screen.getByLabelText(f.options), 'Granel{enter} {enter}Seca')
      const up = screen.getByRole('button', { name: 'Subir: Carga' })
      await userEvent.click(up)
      expect(up).toHaveFocus()
      await userEvent.click(screen.getByRole('button', { name: f.save }))

      expect(await screen.findByText(texts.common.saved)).toBeInTheDocument()
      expect(fields()).toMatchObject([
        { label: 'Carga', type: 'select', options: ['Granel', 'Seca'] },
        { id: plate.id, label: 'Patente', required: true },
      ])
      expect(fields()[0]).not.toHaveProperty('id')

      await userEvent.click(screen.getByRole('button', { name: 'Quitar campo: Patente' }))
      expect(screen.getByRole('button', { name: 'Recuperar: Patente' })).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: f.save }))
      await vi.waitFor(() => expect(sent).toHaveLength(2))
      expect(fields()).toMatchObject([
        { id: created.id, is_active: true },
        { id: plate.id, is_active: false },
      ])
    })
  })

  it('una plantilla propone compartir los recursos que ya existen', async () => {
    const template: Template = {
      key: 'demo',
      category: 'health',
      title: 'Centro de ejemplo',
      summary: 'Resumen',
      calendar: { ...calendar, name: 'Hora' },
      fields: [],
      resources: ['Box 1', 'Box 2'],
      schedule: [{ weekdays: [1, 2, 3], start_minute: 540, end_minute: 780 }],
    }
    routes['GET /api/v1/calendar-templates'] = () => Response.json({ items: [template] })
    record('POST /api/v1/calendars/from-template', () => Response.json(calendar, { status: 201 }))
    renderApp('/admin/calendarios')
    await userEvent.click(await screen.findByRole('button', { name: c.useTemplate }))
    await userEvent.click(await screen.findByRole('button', { name: /Elegir Centro/ }))

    expect(await screen.findByText(/Lunes a miércoles, 09:00 a 13:00/)).toBeInTheDocument()
    const existing = screen.getByLabelText('Box 1')
    expect(existing).toBeChecked()
    expect(screen.getByLabelText(texts.templates.added)).toHaveValue('')
    await userEvent.click(existing)
    await userEvent.click(screen.getByRole('button', { name: c.createSubmit }))
    expect(screen.getByRole('alert')).toHaveTextContent(texts.templates.noResource)
    expect(sent).toEqual([])

    await userEvent.click(existing)
    await userEvent.type(screen.getByLabelText(texts.templates.added), ' Box 9 {enter}')
    await userEvent.click(screen.getByRole('button', { name: c.createSubmit }))
    expect(await screen.findByRole('button', { name: c.useTemplate })).toBeInTheDocument()
    expect(sent[0]![1]).toEqual({
      template: 'demo',
      name: 'Hora',
      resource_ids: [box.id],
      new_resources: ['Box 9'],
      location: null,
    })
  })

  describe('bloqueos', () => {
    const t = texts.blocks
    const inventory: AvailabilityBlock = {
      id: '00000000-0000-0000-0000-0000000000b1',
      resource_id: box.id,
      starts_on: '2026-05-11',
      ends_on: '2026-05-12',
      start_minute: 540,
      end_minute: 1440,
      reason: 'Inventario',
    }
    let items: AvailabilityBlock[]

    beforeEach(() => {
      items = [inventory]
      // Solo se piden los vigentes: la dirección lleva la fecha de hoy.
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format()
      routes[`GET /api/v1/availability-blocks?from=${today}&limit=100&offset=0`] = () =>
        Response.json({ items, total: items.length })
    })

    it('bloquea una franja de algunos recursos', async () => {
      record('POST /api/v1/availability-blocks', () =>
        Response.json({ affected: 2 }, { status: 201 }),
      )
      renderApp('/admin/bloqueos')
      await userEvent.click(await screen.findByRole('button', { name: t.create }))
      await userEvent.click(screen.getByLabelText(t.some))
      const submit = screen.getByRole('button', { name: t.createSubmit })
      fireEvent.change(screen.getByLabelText(t.from), { target: { value: '2026-05-11' } })
      expect(screen.getByLabelText(t.to)).toHaveValue('2026-05-11')
      await userEvent.click(submit)
      expect(screen.getByRole('alert')).toHaveTextContent(t.noResource)

      await userEvent.click(await screen.findByLabelText('Box 1'))
      await userEvent.click(screen.getByLabelText(t.allDay))
      fireEvent.change(screen.getByLabelText(t.start), { target: { value: '22:00' } })
      fireEvent.change(screen.getByLabelText(t.end), { target: { value: '09:00' } })
      await userEvent.click(submit)
      expect(screen.getByRole('alert')).toHaveTextContent(t.order)
      fireEvent.change(screen.getByLabelText(t.end), { target: { value: '00:00' } })
      fireEvent.change(screen.getByLabelText(t.to), { target: { value: '2026-05-10' } })
      await userEvent.click(submit)
      expect(screen.getByRole('alert')).toHaveTextContent(t.days)
      expect(sent).toEqual([])
      fireEvent.change(screen.getByLabelText(t.to), { target: { value: '2026-05-12' } })
      await userEvent.click(submit)

      expect(await screen.findByRole('button', { name: t.create })).toBeInTheDocument()
      expect(sent[0]![1]).toEqual({
        resource_ids: [box.id],
        starts_on: '2026-05-11',
        ends_on: '2026-05-12',
        start_minute: 1320,
        end_minute: 1440,
        reason: null,
      })
      expect(screen.getByText(texts.affected.caused(2))).toBeInTheDocument()
      expect(screen.getByRole('link', { name: texts.affected.review })).toHaveAttribute(
        'href',
        '/reservas/afectadas',
      )
    })

    it('quita un bloqueo después de confirmar', async () => {
      routes[`DELETE /api/v1/availability-blocks/${inventory.id}`] = () => {
        items = []
        return new Response(null, { status: 204 })
      }
      renderApp('/admin/bloqueos')
      expect(await screen.findByText('Box 1 · Inventario')).toBeInTheDocument()
      expect(screen.getByText(/09:00 – 00:00/)).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: /Quitar bloqueo: Box 1/ }))
      await userEvent.click(screen.getByRole('button', { name: t.removeSubmit }))
      expect(await screen.findByText(t.empty)).toBeInTheDocument()
    })
  })

  describe('reservas', () => {
    const t = texts.bookings
    const url = '/api/v1/bookings/00000000-0000-0000-0000-0000000000d1'
    const fields: CalendarField[] = [
      {
        id: '00000000-0000-0000-0000-0000000000f1',
        key: 'bultos',
        label: 'Bultos',
        type: 'number',
        required: true,
        options: null,
        show_in_summary: false,
        visible_on_display: false,
        is_active: true,
      },
    ]
    const slot: Slot = {
      resource_id: box.id,
      timezone: 'Pacific/Easter',
      start_at: '2026-05-11T23:30:00-06:00',
      end_at: '2026-05-12T00:00:00-06:00',
    }
    const booking: Booking = {
      id: url.split('/').at(-1)!,
      calendar_id: calendar.id,
      calendar_name: 'Consulta',
      calendar_color: 'teal',
      subject_label: null,
      resource_id: box.id,
      resource_name: 'Box 1',
      resource_location: null,
      timezone: 'America/Santiago',
      subject: 'Luna',
      start_at: '2090-05-11T09:00:00-04:00',
      end_at: '2090-05-11T09:30:00-04:00',
      blocks: 1,
      status: 'confirmed',
      version: 3,
      extra_data: { bultos: 4 },
      requested_by: 'Ana Ficticia',
      arrived_at: null,
      service_started_at: null,
      steps: [],
      change_closes_at: '2090-05-10T09:00:00-04:00',
    }
    let asked: URLSearchParams[]

    beforeEach(() => {
      permissions = ['catalog.read', 'slots.read', 'bookings.create', 'bookings.read_own']
      routes['GET /api/v1/calendars?limit=100&offset=0'] = () =>
        Response.json({ items: [{ ...calendar, max_blocks: 3 }], total: 1 })
      routes[`GET /api/v1/calendars/${calendar.id}/fields`] = () => Response.json({ fields })
      routes[`GET ${url}`] = () => Response.json(booking)
      asked = []
      const answer = vi.mocked(fetch).getMockImplementation()!
      vi.mocked(fetch).mockImplementation((target, init) => {
        const [path, query] = String(target).split('?')
        if (!path!.endsWith('slots')) return answer(target, init)
        asked.push(new URLSearchParams(query))
        return Promise.resolve(Response.json({ items: path!.endsWith('next-slots') ? [slot] : [] }))
      })
    })

    it('conserva lo escrito si el horario se ocupó', async () => {
      const replies = [problem(409, 'BOOKING_TIME_CONFLICT'), Response.json(booking)]
      record('POST /api/v1/bookings', () => replies.shift()!)
      renderApp('/reservas/nueva')

      expect(await screen.findByText(/lunes.* 11 de mayo de 2026, 23:30 – 00:00/)).toBeVisible()
      expect(screen.getByText('Box 1 · hora de Pacific/Easter · En curso')).toBeInTheDocument()
      expect(await screen.findByText(texts.slots.noDay)).toBeInTheDocument()
      await userEvent.selectOptions(screen.getByLabelText(texts.slots.duration), '1 h')
      const pick = { name: /^Elegir lunes/ }
      await userEvent.click(await screen.findByRole('button', pick))
      await userEvent.type(await screen.findByLabelText(texts.fields.subject), 'Luna')
      await userEvent.type(screen.getByLabelText('Bultos'), '4')
      await userEvent.click(screen.getByRole('button', { name: t.submit }))

      expect(await screen.findByRole('alert')).toHaveTextContent('se acaba de ocupar')
      expect(screen.getByLabelText(texts.slots.duration)).toHaveValue('2')
      await userEvent.click(await screen.findByRole('button', pick))
      expect(await screen.findByLabelText('Bultos')).toHaveValue(4)
      await userEvent.click(screen.getByRole('button', { name: t.submit }))

      expect(await screen.findByText(t.created)).toBeInTheDocument()
      expect(sent[1]![1]).toEqual({
        calendar_id: calendar.id,
        resource_id: box.id,
        start_at: slot.start_at,
        blocks: 2,
        subject: 'Luna',
        extra_data: { bultos: 4 },
      })
    })

    it('cambia el horario con la versión vista y avisa si otra persona se adelantó', async () => {
      record(`PATCH ${url}`, () => {
        routes[`GET ${url}`] = () => Response.json({ ...booking, subject: 'Sol', version: 4 })
        return problem(409, 'BOOKING_VERSION_CONFLICT')
      })
      renderApp(`/reservas/${booking.id}`)
      await userEvent.click(await screen.findByRole('button', { name: t.move }))
      await userEvent.click(await screen.findByRole('button', { name: /^Elegir lunes/ }))
      expect(screen.getByText(/2090, 09:00 – 09:30 · Box 1/)).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: t.moveSubmit }))

      expect(await screen.findByRole('heading', { name: 'Sol' })).toBeInTheDocument()
      expect(screen.getByRole('alert')).toHaveTextContent('Otra persona cambió')
      expect(asked[0]!.get('booking_id')).toBe(booking.id)
      expect(sent[0]![1]).toEqual({
        version: 3,
        start_at: slot.start_at,
        resource_id: box.id,
        blocks: 1,
      })
    })

    it('cancela con motivo y deja de ofrecer cambios', async () => {
      record(`POST ${url}/cancel`, () => {
        routes[`GET ${url}`] = () => Response.json({ ...booking, status: 'cancelled', version: 4 })
        return routes[`GET ${url}`]!()
      })
      renderApp(`/reservas/${booking.id}`)
      expect(await screen.findByText('Bultos')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: t.cancel }))
      await userEvent.type(screen.getByLabelText(/Motivo/), ' Viaje ')
      await userEvent.click(screen.getByRole('button', { name: t.cancelSubmit }))

      expect(await screen.findByText(t.statuses.cancelled)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: t.edit })).not.toBeInTheDocument()
      expect(sent[0]![1]).toEqual({ version: 3, reason: 'Viaje' })
    })

    describe('atención', () => {
      const a = texts.attention
      const arrived = { ...booking, arrived_at: '2090-05-11T08:55:00-04:00' }

      it('avanza con la versión vigente y deshace', async () => {
        const saved: Booking[] = [
          { ...arrived, version: 4, steps: ['start', 'undo-step'] },
          { ...booking, version: 5, steps: ['arrive', 'start'] },
        ]
        const reply = () => {
          const next = saved.shift()!
          routes[`GET ${url}`] = () => Response.json(next)
          return Response.json(next)
        }
        routes[`GET ${url}`] = () => Response.json({ ...booking, steps: ['arrive', 'start'] })
        record(`POST ${url}/arrive`, reply)
        record(`POST ${url}/undo-step`, reply)
        renderApp(`/reservas/${booking.id}`)

        // Un doble clic registra un solo paso.
        await userEvent.dblClick(await screen.findByRole('button', { name: a.steps.arrive }))
        expect(await screen.findByText(a.done.arrive)).toBeInTheDocument()
        expect(screen.getByText(a.arrivedAt)).toBeInTheDocument()
        expect(screen.getByRole('button', { name: a.steps.start })).toHaveFocus()
        await userEvent.click(screen.getByRole('button', { name: a.steps['undo-step'] }))
        expect(await screen.findByText(a.done['undo-step'])).toHaveFocus()
        expect(await screen.findByRole('button', { name: a.steps.arrive })).toBeInTheDocument()
        expect(sent.map(([, body]) => body)).toEqual([{ version: 3 }, { version: 4 }])
      })

      it('pide confirmación para terminar y no deja mover una atención en curso', async () => {
        routes[`GET ${url}`] = () =>
          Response.json({
            ...arrived,
            service_started_at: '2090-05-11T09:00:00-04:00',
            steps: ['complete', 'undo-step'],
          })
        record(`POST ${url}/complete`, () => {
          routes[`GET ${url}`] = () =>
            Response.json({ ...booking, status: 'completed', version: 4 })
          return routes[`GET ${url}`]!()
        })
        renderApp(`/reservas/${booking.id}`)

        expect(await screen.findByText(a.locked)).toBeInTheDocument()
        expect(screen.getByText(a.inService)).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: t.move })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: t.cancel })).not.toBeInTheDocument()
        await userEvent.click(screen.getByRole('button', { name: a.steps.complete }))
        expect(sent).toEqual([])
        await userEvent.click(screen.getByRole('button', { name: a.confirmSubmit.complete }))
        expect(await screen.findByText(a.done.complete)).toBeInTheDocument()
        expect(screen.getByText(t.statuses.completed)).toBeInTheDocument()
        expect(screen.queryByText(texts.share.title)).not.toBeInTheDocument()
      })

      it('avisa si otra persona registró antes el paso', async () => {
        routes[`GET ${url}`] = () => Response.json({ ...booking, steps: ['arrive', 'start'] })
        record(`POST ${url}/arrive`, () => {
          routes[`GET ${url}`] = () =>
            Response.json({ ...arrived, version: 4, steps: ['start', 'undo-step'] })
          return problem(409, 'BOOKING_VERSION_CONFLICT')
        })
        renderApp(`/reservas/${booking.id}`)
        await userEvent.click(await screen.findByRole('button', { name: a.steps.arrive }))
        expect(await screen.findByRole('alert')).toHaveTextContent('Otra persona cambió')
        expect(await screen.findByText(a.arrivedAt)).toBeInTheDocument()
      })

      it('tras un conflicto al editar, un paso no reabre la edición', async () => {
        routes[`GET ${url}`] = () => Response.json({ ...booking, steps: ['arrive', 'start'] })
        record(`PATCH ${url}`, () => problem(409, 'BOOKING_VERSION_CONFLICT'))
        record(`POST ${url}/arrive`, () => {
          routes[`GET ${url}`] = () =>
            Response.json({ ...arrived, version: 4, steps: ['start', 'undo-step'] })
          return routes[`GET ${url}`]!()
        })
        renderApp(`/reservas/${booking.id}`)
        await userEvent.click(await screen.findByRole('button', { name: t.edit }))
        await userEvent.click(await screen.findByRole('button', { name: texts.common.save }))
        await userEvent.click(await screen.findByRole('button', { name: a.steps.arrive }))
        expect(await screen.findByText(a.done.arrive)).toBeInTheDocument()
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: texts.common.save })).not.toBeInTheDocument()
      })
    })

    it('copia la confirmación sin los datos del formulario', async () => {
      routes[`GET ${url}`] = () => Response.json({ ...booking, resource_location: 'Sede Sur' })
      const user = userEvent.setup()
      renderApp(`/reservas/${booking.id}`)
      await user.click(await screen.findByRole('button', { name: texts.share.copy }))
      expect(await screen.findByText(texts.share.copied)).toBeInTheDocument()
      expect(await navigator.clipboard.readText()).toMatch(
        /^Reserva confirmada en Empresa Ficticia\nLuna\n.*11 de mayo de 2090, 09:00 – 09:30\nBox 1 · Sede Sur$/,
      )
      expect(screen.getByRole('link', { name: texts.share.file })).toHaveAttribute(
        'href',
        `${url}/calendar.ics`,
      )

      vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('sin permiso'))
      await user.click(screen.getByRole('button', { name: texts.share.copy }))
      expect(await screen.findByText(texts.share.failed)).toBeInTheDocument()
      expect(screen.getByText(/^Reserva confirmada en/)).toBeInTheDocument()
    })

    it('reúne las reservas afectadas', async () => {
      permissions = [...permissions, 'bookings.read_all']
      const path = 'GET /api/v1/bookings/affected?limit=50&offset=0'
      routes[path] = () => Response.json({ items: [booking], total: 1 })
      renderApp('/reservas')
      expect(await screen.findByText(texts.affected.pending(1))).toBeInTheDocument()
      await userEvent.click(screen.getByRole('link', { name: texts.affected.review }))
      expect(await screen.findByRole('link', { name: 'Luna' })).toBeInTheDocument()
      // La ayuda es la de esta pantalla, no la de una reserva.
      await userEvent.click(screen.getByRole('button', { name: texts.help.title }))
      expect(screen.getByText('Reservas afectadas por un cambio')).toBeInTheDocument()
    })

    it('busca por texto al dejar de escribir', async () => {
      const searches: URLSearchParams[] = []
      const answer = vi.mocked(fetch).getMockImplementation()!
      vi.mocked(fetch).mockImplementation((target, init) => {
        const [path, query] = String(target).split('?')
        if (path !== '/api/v1/bookings') return answer(target, init)
        searches.push(new URLSearchParams(query))
        return Promise.resolve(Response.json({ items: [], total: 0 }))
      })
      renderApp('/reservas')
      expect(await screen.findByText(t.empty)).toBeInTheDocument()
      await userEvent.type(screen.getByLabelText(new RegExp(`^${t.search}`)), ' muñoz ')
      expect(await screen.findByText(t.notFound)).toBeInTheDocument()
      expect(searches.map((query) => query.get('q'))).toEqual([null, 'muñoz'])

      // Un rango de un año solo se admite con texto.
      const from = screen.getByLabelText(t.from)
      fireEvent.change(from, { target: { value: '2026-01-01' } })
      fireEvent.change(screen.getByLabelText(t.to), { target: { value: '2026-12-31' } })
      expect(screen.queryByText(t.range(366))).not.toBeInTheDocument()
      await userEvent.clear(screen.getByLabelText(new RegExp(`^${t.search}`)))
      expect(await screen.findByText(t.range(62))).toBeInTheDocument()
    })

    describe('agenda', () => {
      const g = texts.agenda
      const a = texts.attention
      const shown: Agenda = {
        resources: [
          {
            id: box.id,
            name: 'Box 1',
            location: null,
            timezone: 'America/Santiago',
            windows: [{ weekday: 4, start_minute: 540, end_minute: 780 }],
          },
        ],
        blocks: [
          {
            id: '00000000-0000-0000-0000-0000000000b2',
            resource_id: null,
            starts_on: '2090-05-11',
            ends_on: '2090-05-11',
            start_minute: 720,
            end_minute: 780,
            reason: 'Inventario',
          },
        ],
        bookings: [
          {
            ...booking,
            steps: ['arrive', 'start'],
            summary: [{ label: 'Urgente', type: 'boolean', value: true }],
            affected: true,
          },
          {
            ...booking,
            id: '00000000-0000-0000-0000-0000000000d2',
            calendar_id: '00000000-0000-0000-0000-0000000000c2',
            calendar_name: 'Peluquería',
            subject: 'Sol',
            start_at: '2090-05-11T10:00:00-04:00',
            end_at: '2090-05-11T10:30:00-04:00',
            steps: [],
            summary: [],
            affected: false,
          },
        ],
      }
      const day = 'GET /api/v1/agenda?from=2090-05-11&to=2090-05-11'

      beforeEach(() => {
        permissions = [...permissions, 'bookings.read_all', 'bookings.close']
        routes[day] = () => Response.json(shown)
        routes[`${day}&calendar_id=${calendar.id}`] = routes[day]
      })

      it('registra el siguiente paso desde la lista y lo deshace', async () => {
        record(`POST ${url}/arrive`, () =>
          Response.json({ ...booking, version: 4, steps: ['start', 'undo-step'] }),
        )
        record(`POST ${url}/undo-step`, () =>
          Response.json({ ...booking, version: 5, steps: ['arrive', 'start'] }),
        )
        renderApp('/agenda?dia=2090-05-11')
        expect(
          await screen.findByText(`${g.blocked('Inventario')}`, { exact: false }),
        ).toBeVisible()
        expect(screen.getByText(g.affected)).toBeInTheDocument()
        expect(screen.getByText('Urgente:').parentElement).toHaveTextContent('Urgente: Sí')
        // Solo el paso natural: lo demás se hace en el detalle.
        expect(screen.queryByRole('button', { name: /^Iniciar atención/ })).not.toBeInTheDocument()
        await userEvent.click(screen.getByRole('button', { name: `${a.steps.arrive}: Luna` }))
        expect(await screen.findByText(a.done.arrive)).toBeInTheDocument()
        await userEvent.click(screen.getByRole('button', { name: a.steps['undo-step'] }))
        expect(await screen.findByText(a.done['undo-step'])).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: a.steps['undo-step'] })).not.toBeInTheDocument()
        expect(sent.map(([, body]) => body)).toEqual([{ version: 3 }, { version: 4 }])
      })

      it('en la lista de un calendario omite las de otros', async () => {
        renderApp(`/agenda?dia=2090-05-11&calendario=${calendar.id}`)
        expect(await screen.findByRole('link', { name: 'Luna' })).toBeInTheDocument()
        expect(screen.queryByRole('link', { name: 'Sol' })).not.toBeInTheDocument()
      })

      it('en pantalla ancha abre la reserva desde su columna y confirma el término', async () => {
        vi.stubGlobal('matchMedia', (query: string) => ({
          matches: /reduce|min-width/.test(query),
          addEventListener: () => {},
          removeEventListener: () => {},
        }))
        shown.bookings[0]!.steps = ['complete', 'undo-step']
        record(`POST ${url}/complete`, () =>
          Response.json({ ...booking, status: 'completed', version: 4, steps: [] }),
        )
        renderApp(`/agenda?dia=2090-05-11&calendario=${calendar.id}`)
        const column = within(await screen.findByRole('region', { name: 'Box 1' }))
        // El recurso compartido no parece libre.
        expect(
          column.getByRole('button', { name: /^10:00 – 10:30.*Sol.*Peluquería/ }),
        ).toBeVisible()
        await userEvent.click(column.getByRole('button', { name: /^09:00 – 09:30.*Luna/ }))
        const dialog = within(screen.getByRole('dialog', { name: 'Luna' }))
        await userEvent.click(dialog.getByRole('button', { name: /^Terminar/ }))
        expect(sent).toEqual([])
        await userEvent.click(dialog.getByRole('button', { name: a.confirmSubmit.complete }))
        expect(await screen.findByText(a.done.complete)).toBeInTheDocument()
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      })

      it('es la página de inicio y precarga la nueva reserva', async () => {
        vi.mocked(fetch).mockImplementation(
          ((answer) => (target: RequestInfo | URL, init?: RequestInit) =>
            String(target).startsWith('/api/v1/agenda')
              ? Promise.resolve(Response.json({ ...shown, bookings: [] }))
              : answer(target, init))(vi.mocked(fetch).getMockImplementation()!),
        )
        renderApp('/')
        expect(await screen.findByRole('heading', { name: g.title })).toBeInTheDocument()
        fireEvent.change(screen.getByLabelText(texts.slots.date), {
          target: { value: '2090-05-11' },
        })
        await userEvent.selectOptions(await screen.findByLabelText(texts.slots.resource), 'Box 1')
        await userEvent.click(screen.getByRole('button', { name: t.create }))
        expect(await screen.findByLabelText(texts.slots.date)).toHaveValue('2090-05-11')
        await vi.waitFor(() => expect(asked.length).toBeGreaterThan(0))
        expect(asked[0]!.get('resource_id')).toBe(box.id)
      })
    })

    it.each([
      ['solicitante', [], false],
      ['supervisor', ['bookings.override_window'], true],
    ] as const)('vencido el plazo, %s', async (_, extra, canMove) => {
      permissions = [...permissions, ...extra]
      routes[`GET ${url}`] = () =>
        Response.json({ ...booking, change_closes_at: '2020-01-01T00:00:00Z' })
      renderApp(`/reservas/${booking.id}`)

      expect(await screen.findByText(canMove ? t.exceptionHint : t.closed)).toBeInTheDocument()
      expect(screen.queryAllByRole('button', { name: t.move })).toHaveLength(canMove ? 1 : 0)
      expect(screen.getByRole('button', { name: t.edit })).toBeInTheDocument()
    })
  })

  it('un supervisor ve horarios, pero no administra el catálogo', async () => {
    permissions = ['catalog.read', 'availability.manage']
    renderApp('/admin/recursos')

    expect(await screen.findByRole('button', { name: 'Horario Box 1' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Editar/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: texts.resources.create })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: texts.nav.calendars })).not.toBeInTheDocument()
  })
})
