import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from './accessibility'
import { baseBranding } from './branding'
import { goTo } from './menu'

const counts = { total: 12, confirmed: 3, completed: 6, no_show: 1, cancelled: 2 }
const totals = { ...counts, unclosed: 1, no_show_rate: 0.14, cancel_rate: 0.17, average_wait: 11 }
const resources = Array.from({ length: 14 }, (_, index) => ({
  id: `00000000-0000-0000-0000-0000000000${10 + index}`,
  name: `Andén ${index + 1}`,
  location: 'Bodega Sur con un nombre bastante extenso',
  timezone: null,
  is_active: true,
  has_schedule: true,
  ...counts,
  booked_minutes: 300,
  available_minutes: 600,
  occupancy: index === 0 ? 1.2 : 0.5,
}))
const calendar = { id: 'c1', name: 'Retiro de carga', is_active: true, resource_ids: ['r1'] }

/** Un mes de una empresa ficticia; las cifras reales se prueban en backend/tests. */
async function mockReports(page: Page) {
  const asked: string[] = []
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/api/v1', '')
    const json = (body: object, status = 200) => route.fulfill({ status, json: body })
    asked.push(path + url.search)
    if (path === '/branding') return json(baseBranding)
    if (path === '/auth/me') {
      return json({
        user: {
          id: '00000000-0000-0000-0000-0000000000a1',
          username: 'ana.ficticia',
          full_name: 'Ana Ficticia',
          role: 'supervisor',
          must_change_password: false,
        },
        permissions: [
          'catalog.read',
          'bookings.create',
          'bookings.read_own',
          'bookings.read_all',
          'reports.read',
        ],
        company: { name: 'Empresa Ficticia', timezone: 'America/Santiago' },
        version: '0.1.0',
        csrf_token: 'x',
        password_min_length: 12,
      })
    }
    if (path === '/resources') return json({ items: resources, total: resources.length })
    if (path === '/calendars') return json({ items: [calendar], total: 1 })
    if (path === '/bookings/affected') return json({ items: [], total: 0 })
    if (path === '/dashboard') {
      return json({
        today: '2090-05-11',
        totals: counts,
        waiting: 2,
        in_service: 1,
        occupancy: 0.5,
        resources,
        upcoming: ['Transportes Ficticios con un nombre bastante extenso', 'Carga Demo'].map(
          (subject, index) => ({
            id: `00000000-0000-0000-0000-0000000000d${index}`,
            calendar_name: calendar.name,
            calendar_color: 'amber',
            resource_name: 'Andén 1',
            resource_location: 'Bodega Sur',
            timezone: index ? 'America/Lima' : 'America/Santiago',
            subject,
            start_at: '2090-05-11T09:00:00-04:00',
            end_at: '2090-05-11T09:30:00-04:00',
            status: 'confirmed',
            arrived_at: index ? null : '2090-05-11T08:55:00-04:00',
            service_started_at: null,
          }),
        ),
        days: Array.from({ length: 7 }, (_, index) => ({
          day: `2090-05-${11 + index}`,
          total: index * 7,
        })),
        unclosed: 4,
        unclosed_since: '2090-04-11',
      })
    }
    if (path === '/reports/summary') {
      const period = {
        first: url.searchParams.get('from'),
        last: url.searchParams.get('to'),
        totals,
        occupancy: 0.5,
      }
      return json({
        current: period,
        previous: { ...period, totals: { ...totals, total: 10 } },
        days: [{ day: url.searchParams.get('to'), ...counts }],
        calendars: [{ ...totals, id: calendar.id, name: calendar.name, color: 'amber' }],
        resources,
        hours: Array.from({ length: 15 }, (_, index) => ({
          weekday: (index % 7) + 1,
          hour: 8 + index,
          total: index,
        })),
      })
    }
    if (path === '/reports/report.xlsx') {
      return route.fulfill({
        body: 'contenido',
        headers: { 'Content-Disposition': 'attachment; filename="reporte.xlsx"' },
      })
    }
    return json({ status: 422, code: 'REPORT_TOO_LARGE', title: '' }, 422)
  })
  return asked
}

for (const scheme of ['light', 'dark'] as const) {
  test(`TC-REP: el inicio resume el día (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await mockReports(page)
    await page.goto('/')
    await expect(page).toHaveURL('/inicio')
    await expect(page.getByText('4 reservas de días anteriores')).toBeVisible()
    await expectAccessible(page)

    await page.getByRole('button', { name: 'Ver los 14' }).click()
    await expect(page.getByText('Andén 14')).toBeVisible()
    await page.getByRole('link', { name: 'Revisar y cerrar' }).click()
    await expect(page.getByLabel('Estado')).toHaveValue('confirmed')
    await expect(page.getByLabel('Hasta')).toHaveValue('2090-05-10')
  })

  test(`TC-REP: un reporte se filtra, se lee y se descarga (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    const asked = await mockReports(page)
    await page.goto('/')
    await goTo(page, 'Reportes')
    const chart = page.getByRole('group', { name: 'Reservas por día' })
    await expect(chart).toBeVisible()
    await expectAccessible(page)

    // El detalle se lee con el teclado, sin salirse de la pantalla.
    await chart.focus()
    await page.keyboard.press('ArrowLeft')
    await expect(chart.getByText('Inasistencias')).toBeVisible()
    await expectAccessible(page)

    await page.getByRole('button', { name: 'Ver como tabla: Ocupación por recurso' }).click()
    await expect(page.getByRole('cell', { name: '120%' })).toBeVisible()
    await page.getByLabel('Período').selectOption('Elegir fechas')
    await page.getByLabel('Desde').fill('2090-01-01')
    await page.getByLabel('Hasta').fill('2090-12-31')
    await expect(page.getByRole('group', { name: 'Reservas por mes' })).toBeVisible()
    await page.getByLabel('Calendario', { exact: true }).selectOption('Retiro de carga')
    await expect.poll(() => asked.at(-1)).toContain('from=2090-01-01&to=2090-12-31&calendar_id=c1')
    await expectAccessible(page)

    await page.emulateMedia({ media: 'print' })
    const scope = 'Empresa Ficticia · Retiro de carga · Todos los recursos'
    await expect(page.getByText(scope)).toBeVisible()
    await expect(page.getByLabel('Período')).toBeHidden()
    await page.emulateMedia({ media: 'screen' })

    const saving = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Descargar Excel' }).click()
    expect((await saving).suggestedFilename()).toBe('reporte.xlsx')
    await page.getByRole('button', { name: 'Descargar CSV' }).click()
    await expect(page.getByRole('alert')).toContainText('Son demasiadas reservas')
  })
}

test('el menú se achica, se recorre con el teclado y recuerda la elección', async ({
  page,
  viewport,
}) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await mockReports(page)
  await page.goto('/')
  await expect(page.getByText('Próximos 7 días')).toBeVisible()
  if (viewport!.width < 768) {
    const open = page.getByRole('button', { name: 'Abrir menú' })
    await open.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Principal' })).toBeVisible()
    await expectAccessible(page)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(open).toBeFocused()
    return
  }
  const menu = page.locator('aside')
  await page.getByRole('button', { name: 'Achicar menú' }).press('Enter')
  await expect.poll(async () => (await menu.boundingBox())!.width).toBeLessThan(80)
  await page.getByRole('link', { name: 'Reportes' }).focus()
  // Con solo iconos, el nombre aparece al lado del enfocado.
  await expect(menu.getByText('Reportes').last()).toBeInViewport()
  await expectAccessible(page)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Expandir menú' })).toBeVisible()
})
