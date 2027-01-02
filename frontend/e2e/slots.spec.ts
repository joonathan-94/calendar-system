import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from './accessibility'
import { baseBranding } from './branding'

const CALENDAR = '00000000-0000-0000-0000-00000000000c'
const docks = ['Bodega Norte', 'Bodega Sur con un nombre bastante extenso'].map(
  (location, index) => ({
    id: `00000000-0000-0000-0000-00000000000${index}`,
    name: 'Andén 1',
    location,
    timezone: null,
    is_active: true,
    has_schedule: true,
  }),
)

async function mockSlots(page: Page) {
  let blocks: Record<string, unknown>[] = []
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/api/v1', '')
    const json = (body: object, status = 200) => route.fulfill({ status, json: body })
    if (path === '/branding') return json(baseBranding)
    if (path === '/auth/me') {
      return json({
        user: {
          id: '00000000-0000-0000-0000-000000000001',
          username: 'ana.ficticia',
          full_name: 'Ana Ficticia',
          role: 'supervisor',
          must_change_password: false,
        },
        permissions: ['catalog.read', 'slots.read', 'availability.manage', 'bookings.read_all'],
        company: { name: 'Empresa Ficticia', timezone: 'America/Santiago' },
        version: '0.1.0',
        csrf_token: 'x',
      })
    }
    if (path === '/resources') return json({ items: docks, total: docks.length })
    if (path === '/calendars') {
      const calendar = {
        id: CALENDAR,
        name: 'Retiro de carga',
        block_minutes: 30,
        max_blocks: 4,
        is_active: true,
        resource_ids: docks.map(({ id }) => id),
      }
      return json({ items: [calendar], total: 1 })
    }
    if (path.endsWith('slots')) {
      const items = docks.map(({ id }) => ({
        resource_id: id,
        timezone: 'America/Santiago',
        start_at: '2090-05-11T09:00:00-04:00',
        end_at: '2090-05-11T09:30:00-04:00',
      }))
      return json({ items: path.endsWith('next-slots') ? items : [] })
    }
    if (request.method() === 'POST') {
      const { resource_ids, ...values } = request.postDataJSON() as { resource_ids: string[] }
      blocks = resource_ids.map((resource_id, index) => ({ ...values, resource_id, id: index }))
      return json({ items: blocks, total: blocks.length }, 201)
    }
    if (request.method() === 'DELETE') {
      blocks.shift()
      return route.fulfill({ status: 204 })
    }
    return json({ items: blocks, total: blocks.length })
  })
}

for (const scheme of ['light', 'dark'] as const) {
  test(`cierra una bodega y quita un bloqueo (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await mockSlots(page)
    await page.goto('/admin/bloqueos')
    await page.getByRole('button', { name: 'Nuevo bloqueo' }).click()
    await page.getByLabel('Algunos recursos').check()
    for (const dock of await page.getByLabel(/Andén 1/).all()) await dock.check()
    await page.getByLabel('Desde el día').fill('2090-05-11')
    await expect(page.getByLabel('Hasta el día')).toHaveValue('2090-05-11')
    await page.getByLabel('Días completos').uncheck()
    await page.getByLabel('Desde las').fill('14:00')
    await page.getByLabel('Hasta las').fill('18:00')
    await page.getByLabel('Motivo').fill('Inventario')
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Crear bloqueo' }).click()

    await expect(page.getByText(/14:00 – 18:00/)).toHaveCount(2)
    await page.getByRole('button', { name: /Quitar bloqueo: Andén 1 · Bodega Norte/ }).click()
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Sí, quitar' }).press('Enter')
    await expect(page.getByText(/14:00 – 18:00/)).toHaveCount(1)
  })

  test(`consulta cupos (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await mockSlots(page)
    await page.goto('/cupos')
    await expect(page.getByText(/11 de mayo de 2090, 09:00 – 09:30/)).toHaveCount(2)
    await page.getByLabel('Duración').selectOption('2 h')
    await expect(page.getByText(/No hay cupos ese día/)).toBeVisible()
    await expectAccessible(page)
  })
}
