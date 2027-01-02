import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Booking, Dashboard, Me, Period, Report } from '../shared/api/client'
import { errorText, texts } from '../shared/i18n/es'
import { me, problem, renderApp, routes, startApp } from './testing'

const SUPERVISOR: Me['permissions'] = [
  'bookings.read_own',
  'bookings.read_all',
  'bookings.create',
  'reports.read',
  'catalog.read',
  'catalog.manage',
  'availability.manage',
]
const box = {
  id: '00000000-0000-0000-0000-00000000000a',
  name: 'Box 1',
  location: null,
  timezone: null,
  is_active: true,
  has_schedule: true,
}
const calendar = {
  id: '00000000-0000-0000-0000-00000000000c',
  name: 'Consulta',
  description: null,
  color: 'teal',
  block_minutes: 30,
  is_active: true,
  resource_ids: [box.id],
}
const counts = { total: 10, confirmed: 4, completed: 3, no_show: 1, cancelled: 2 }
const booking = {
  id: '00000000-0000-0000-0000-0000000000d1',
  calendar_name: 'Consulta',
  calendar_color: 'teal',
  resource_name: 'Box 1',
  resource_location: null,
  timezone: 'America/Santiago',
  subject: 'Luna',
  start_at: '2026-05-11T10:00:00-04:00',
  end_at: '2026-05-11T10:30:00-04:00',
  status: 'confirmed',
  arrived_at: null,
  service_started_at: null,
} as Booking
const dashboard: Dashboard = {
  today: '2026-05-11',
  totals: counts,
  waiting: 2,
  in_service: 1,
  occupancy: 0.455,
  resources: [{ ...box, ...counts, booked_minutes: 240, available_minutes: 528, occupancy: 0.455 }],
  upcoming: [booking],
  days: ['11', '12'].map((day) => ({ day: `2026-05-${day}`, total: 8 })),
  unclosed: 3,
  unclosed_since: '2026-04-11',
}

const list = (items: unknown[]) => () => Response.json({ items, total: items.length })
const wide = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce') || query.includes('width >='),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))

beforeEach(() => {
  startApp()
  routes['GET /api/v1/auth/me'] = () => Response.json({ ...me, permissions: SUPERVISOR })
  routes['GET /api/v1/calendars?limit=100&offset=0'] = list([calendar])
  routes['GET /api/v1/resources?limit=100&offset=0'] = list([box])
  routes['GET /api/v1/bookings/affected?limit=50&offset=0'] = list([])
  routes['GET /api/v1/dashboard'] = () => Response.json(dashboard)
})

describe('menú', () => {
  it('se achica, conserva los nombres y se recuerda', async () => {
    wide()
    const { unmount } = renderApp()
    await userEvent.click(await screen.findByRole('button', { name: texts.nav.collapse }))

    expect(screen.getByRole('button', { name: texts.nav.expand })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(screen.getByRole('link', { name: texts.nav.reports })).toBeInTheDocument()
    unmount()
    renderApp()

    expect(await screen.findByRole('button', { name: texts.nav.expand })).toBeInTheDocument()
  })

  it('en el teléfono es un cajón que se cierra al elegir', async () => {
    renderApp('/cuenta')
    await userEvent.click(await screen.findByRole('button', { name: texts.nav.open }))
    const drawer = within(screen.getByRole('dialog', { name: texts.nav.main }))
    await userEvent.click(drawer.getByRole('link', { name: texts.nav.calendars }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: texts.calendars.title })).toBeInTheDocument()
  })

  it('reúne cuenta, contraseña y tema bajo el nombre, y se cierra con Escape', async () => {
    renderApp('/cuenta')
    const button = await screen.findByRole('button', { name: /^Menú de Ana Ficticia/ })
    await userEvent.click(button)
    await userEvent.click(screen.getByRole('link', { name: texts.nav.changePassword }))

    expect(screen.getByLabelText(texts.password.current)).toHaveFocus()
    await userEvent.click(button)
    expect(screen.getAllByRole('radio', { name: texts.theme.dark })).toHaveLength(2)
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('button', { name: texts.nav.logout })).not.toBeInTheDocument()
    expect(button).toHaveFocus()
  })

  it('el enlace de la pantalla cierra lo que se estaba creando', async () => {
    wide()
    renderApp('/admin/calendarios')
    await userEvent.click(await screen.findByRole('button', { name: texts.calendars.create }))
    expect(screen.getByRole('heading', { name: texts.calendars.create })).toHaveFocus()
    await userEvent.click(screen.getByRole('link', { name: texts.nav.calendars }))

    expect(screen.getByRole('heading', { name: texts.calendars.title })).toBeInTheDocument()
  })
})

describe('TC-REP: inicio', () => {
  const t = texts.home

  it('es la primera pantalla y resume el día sin contar las canceladas', async () => {
    renderApp()
    const total = (await screen.findByText(t.stats.total)).parentElement!

    expect(total).toHaveTextContent('8')
    expect(total).toHaveTextContent('2 canceladas')
    expect(screen.getByText(t.stats.occupancy).parentElement).toHaveTextContent('46%')
    expect(screen.getByRole('link', { name: 'Luna' })).toHaveAttribute(
      'href',
      `/reservas/${booking.id}`,
    )
    expect(screen.getByRole('link', { name: /martes.* 12 de mayo.*: 8 reservas/ })).toHaveAttribute(
      'href',
      '/agenda?dia=2026-05-12',
    )
    expect(screen.getByRole('link', { name: t.close })).toHaveAttribute(
      'href',
      '/reservas?desde=2026-04-11&hasta=2026-05-10&estado=confirmed',
    )
    expect(screen.queryByText(t.steps.title)).not.toBeInTheDocument()
  })

  it('guía los primeros pasos si todavía no hay nada configurado', async () => {
    routes['GET /api/v1/calendars?limit=100&offset=0'] = list([])
    renderApp()

    expect(await screen.findByRole('link', { name: t.steps.calendar.title })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Agregue un recurso.*listo/ })).toBeInTheDocument()
  })
})

describe('TC-REP: reportes', () => {
  const t = texts.reports
  const RANGE = 'from=2026-05-01&to=2026-05-31'
  const totals = {
    ...counts,
    unclosed: 0,
    no_show_rate: 0.25,
    cancel_rate: 0.2,
    average_wait: 12.4,
  }
  const period = (changes: Partial<Period> = {}): Period => ({
    first: '2026-05-01',
    last: '2026-05-31',
    totals,
    occupancy: 0.5,
    ...changes,
  })
  const report: Report = {
    current: period(),
    previous: period({ totals: { ...totals, total: 8, no_show_rate: 0.1 }, occupancy: null }),
    days: [{ day: '2026-05-11', ...counts }],
    calendars: [{ ...totals, id: calendar.id, name: 'Consulta', color: 'teal' }],
    resources: dashboard.resources,
    hours: [{ weekday: 1, hour: 10, total: 8 }],
  }

  beforeEach(() => {
    routes[`GET /api/v1/reports/summary?${RANGE}`] = () => Response.json(report)
  })
  const open = () => renderApp('/reportes?desde=2026-05-01&hasta=2026-05-31')

  it('compara con el período anterior y muestra los mismos datos en una tabla', async () => {
    open()
    const stat = async (name: string) =>
      (await screen.findByText(name, { selector: 'dt' })).parentElement!

    expect(await stat(texts.bookings.title)).toHaveTextContent('▲ 25% más que el período anterior')
    expect(await stat(t.noShow)).toHaveTextContent('25%▲ 15 puntos más')
    expect(await stat(t.occupancy)).toHaveTextContent(t.noPrevious)
    expect(await stat(t.wait)).toHaveTextContent('12 min')
    await userEvent.click(screen.getByRole('button', { name: texts.charts.asTable(t.byDay.day) }))

    const table = within(screen.getByRole('table', { name: t.byDay.day }))
    expect(table.getAllByRole('row')).toHaveLength(32)
    expect(table.getByRole('row', { name: /11 de mayo/ })).toHaveTextContent(/2026341210$/)
  })

  it('muestra el detalle de una columna con las flechas', async () => {
    open()
    const chart = await screen.findByRole('group', { name: t.byDay.day })
    chart.focus()
    await userEvent.keyboard('{ArrowRight}')

    expect(screen.getByText(/1 de mayo de 2026, Completadas: 0/)).toBeInTheDocument()
  })

  it('filtra por calendario y lo deja en la dirección', async () => {
    const asked = vi.fn(() => Response.json(report))
    routes[`GET /api/v1/reports/summary?${RANGE}&calendar_id=${calendar.id}`] = asked
    open()
    await screen.findByRole('option', { name: 'Consulta' })
    await userEvent.selectOptions(screen.getByLabelText(texts.slots.calendar), 'Consulta')

    await vi.waitFor(() => expect(asked).toHaveBeenCalled())
    expect(screen.getByLabelText(texts.bookings.from)).toHaveValue('2026-05-01')
  })

  it('no consulta un período de más de un año', async () => {
    renderApp('/reportes?desde=2025-01-01&hasta=2026-05-31')

    expect(await screen.findByRole('alert')).toHaveTextContent('366 días')
    expect(screen.getByRole('button', { name: t.excel })).toBeDisabled()
  })

  it('descarga el archivo con el nombre que indica el servidor', async () => {
    const saved: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push(this.download)
    })
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL() {} }),
    )
    routes[`GET /api/v1/reports/report.xlsx?${RANGE}`] = () =>
      new Response('x', {
        headers: { 'Content-Disposition': 'attachment; filename="reporte.xlsx"' },
      })
    open()
    await userEvent.click(await screen.findByRole('button', { name: t.excel }))

    await vi.waitFor(() => expect(saved).toEqual(['reporte.xlsx']))
    vi.restoreAllMocks()
  })

  it('explica por qué no se pudo exportar', async () => {
    routes[`GET /api/v1/reports/bookings.csv?${RANGE}`] = () => problem(422, 'REPORT_TOO_LARGE')
    open()
    await userEvent.click(await screen.findByRole('button', { name: t.csv }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      errorText({ code: 'REPORT_TOO_LARGE', title: '' }),
    )
  })
})

describe('lista de reservas', () => {
  it('conserva los filtros al abrir una reserva y volver', async () => {
    const path = '/api/v1/bookings?from=2026-05-01&to=2026-05-31&limit=50&offset=0&status=confirmed'
    routes[`GET ${path}`] = list([booking])
    routes[`GET /api/v1/bookings/${booking.id}`] = () =>
      Response.json({
        ...booking,
        calendar_id: calendar.id,
        extra_data: {},
        steps: [],
        change_closes_at: '2090-01-01T00:00:00Z',
      })
    routes[`GET /api/v1/calendars/${calendar.id}/fields`] = list([])
    renderApp('/reservas?desde=2026-05-01&hasta=2026-05-31&estado=confirmed')
    await userEvent.click(await screen.findByRole('link', { name: 'Luna' }))
    await userEvent.click(await screen.findByRole('link', { name: texts.bookings.toList }))

    expect(await screen.findByLabelText(texts.bookings.status)).toHaveValue('confirmed')
    expect(screen.getByLabelText(texts.bookings.from)).toHaveValue('2026-05-01')
    await userEvent.click(screen.getByRole('link', { name: texts.bookings.clear }))
    expect(screen.getByLabelText(texts.bookings.status)).toHaveValue('')
  })
})

it('una falla al mostrar una pantalla no deja la página en blanco', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  routes['GET /api/v1/dashboard'] = () => Response.json({})
  renderApp()

  expect(await screen.findByText(texts.crash.title)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: texts.nav.open })).toBeInTheDocument()
  quiet.mockRestore()
})
