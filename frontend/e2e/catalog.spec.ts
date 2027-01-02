import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from './accessibility'
import { baseBranding } from './branding'

const RESOURCE = '00000000-0000-0000-0000-00000000000a'
const CALENDAR = '00000000-0000-0000-0000-00000000000c'
type Item = Record<string, unknown>

/** Catálogo vacío en memoria; las reglas reales se prueban en backend/tests. */
async function mockCatalog(page: Page) {
  const calendars: Item[] = []
  const resources: Item[] = []
  let windows: unknown[] = []
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/api/v1', '')
    const method = request.method()
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body as object })
    if (path === '/branding') return json(baseBranding)
    if (path === '/auth/me') {
      return json({
        user: {
          id: '00000000-0000-0000-0000-000000000001',
          username: 'ana.ficticia',
          full_name: 'Ana Ficticia',
          role: 'admin',
          must_change_password: false,
        },
        permissions: [
          'settings.manage',
          'users.manage',
          'catalog.manage',
          'catalog.read',
          'availability.manage',
        ],
        company: { name: 'Empresa Ficticia', timezone: 'America/Santiago' },
        version: '0.1.0',
        csrf_token: 'x',
      })
    }
    if (path.endsWith('/availability')) {
      if (method === 'PUT') ({ windows } = request.postDataJSON() as { windows: unknown[] })
      if (resources[0]) resources[0].has_schedule = windows.length > 0
      return json({ windows })
    }
    const isCalendar = path.startsWith('/calendars')
    const items = isCalendar ? calendars : resources
    if (method === 'GET') return json({ items, total: items.length })
    const data = request.postDataJSON() as Item
    if (method === 'POST') {
      const base = isCalendar
        ? { id: CALENDAR, resource_ids: [] }
        : { id: RESOURCE, has_schedule: false }
      items.push({ ...base, is_active: true, ...data })
      return json(items[0], 201)
    }
    Object.assign(items[0]!, data)
    return json(items[0])
  })
}

for (const scheme of ['light', 'dark'] as const) {
  test(`configura un recurso, su horario y un calendario (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await mockCatalog(page)
    await page.goto('/admin/recursos')
    await expect(page.getByText('Todavía no hay recursos.')).toBeVisible()
    await page.getByRole('button', { name: 'Nuevo recurso' }).click()
    await page.getByLabel('Nombre del recurso').fill('Box con un nombre bastante extenso')
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Crear y definir horario' }).click()

    await page.getByRole('button', { name: 'Agregar tramo, Lunes' }).click()
    await page.getByLabel('Término, Lunes, 1').fill('13:00')
    await page.getByRole('button', { name: 'Agregar tramo, Lunes' }).click()
    await page.getByLabel('Inicio, Lunes, 2').fill('13:00')
    await page.getByLabel('Término, Lunes, 2').fill('18:00')
    await page.getByRole('button', { name: 'Guardar horario' }).click()
    await expect(page.getByRole('alert')).toContainText('se tocan')
    await expectAccessible(page)
    await page.getByLabel('Inicio, Lunes, 2').fill('14:00')
    await page.getByRole('button', { name: 'Copiar el lunes' }).click()
    await page.getByRole('button', { name: 'Guardar horario' }).click()
    await expect(page.getByText('Cambios guardados.')).toBeVisible()
    await page.getByRole('button', { name: 'Volver' }).click()
    await expect(page.getByText('Sin horario')).toHaveCount(0)
    await expectAccessible(page)

    await page.getByRole('link', { name: 'Calendarios' }).click()
    await page.getByRole('button', { name: 'Nuevo calendario' }).click()
    await page.getByLabel('Nombre del calendario').fill('Consulta')
    await page.getByLabel('Turquesa').check()
    await page.getByLabel('Margen entre reservas').fill('10')
    await expect(page.getByLabel('Ofrecer un inicio cada')).toHaveValue('40')
    await page.getByLabel('Box con un nombre').check()
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Crear calendario' }).click()
    await expect(page.getByText('Bloques de 30 min · 1 recurso')).toBeVisible()
    await expectAccessible(page)
  })
}
