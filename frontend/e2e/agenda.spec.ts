import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from './accessibility'
import { baseBranding } from './branding'

const DAY = '2090-05-11'
const docks = ['Andén 1', 'Andén 2', 'Andén 3', 'Andén 4'].map((name, index) => ({
  id: `00000000-0000-0000-0000-00000000000${index}`,
  name,
  location: index ? null : 'Bodega Sur con un nombre bastante extenso',
  timezone: index === 3 ? 'America/Lima' : 'America/Santiago',
  is_active: true,
  has_schedule: true,
  windows: [
    { weekday: 4, start_minute: 480, end_minute: 780 },
    { weekday: 4, start_minute: 840, end_minute: 1200 },
  ],
}))
const calendar = {
  id: 'c1',
  name: 'Retiro de carga',
  is_active: true,
  resource_ids: [docks[0]!.id],
}
const booking = {
  id: '00000000-0000-0000-0000-0000000000d1',
  calendar_id: calendar.id,
  calendar_name: calendar.name,
  calendar_color: 'teal',
  resource_id: docks[0]!.id,
  subject: 'Transportes Ficticios con un nombre bastante extenso',
  start_at: `${DAY}T09:00:00-04:00`,
  end_at: `${DAY}T09:15:00-04:00`,
  status: 'confirmed',
  version: 1,
  arrived_at: null as string | null,
  service_started_at: null,
  steps: ['arrive', 'start', 'no-show'],
  summary: [{ label: 'Patente', type: 'text', value: 'AB12' }],
  affected: true,
}

async function mockAgenda(page: Page) {
  let current = booking
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    const json = (body: object) => route.fulfill({ json: body })
    if (path === '/branding') return json(baseBranding)
    if (path === '/auth/me') {
      return json({
        user: {
          id: '00000000-0000-0000-0000-0000000000a1',
          username: 'ana.ficticia',
          full_name: 'Ana Ficticia',
          role: 'operator',
          must_change_password: false,
        },
        permissions: [
          'bookings.create',
          'bookings.read_own',
          'bookings.read_all',
          'bookings.close',
        ],
        company: { name: 'Empresa Ficticia', timezone: 'America/Santiago' },
        version: '0.1.0',
        csrf_token: 'x',
        password_min_length: 12,
      })
    }
    if (path === '/resources') return json({ items: docks, total: docks.length })
    if (path === '/calendars') return json({ items: [calendar], total: 1 })
    if (path === '/bookings/affected') return json({ items: [], total: 0 })
    if (path.endsWith('/arrive')) {
      current = {
        ...current,
        version: 2,
        arrived_at: `${DAY}T08:55:00-04:00`,
        steps: ['start', 'undo-step'],
      }
      return json(current)
    }
    if (path.endsWith('/undo-step')) {
      current = { ...booking, version: 3 }
      return json(current)
    }
    return json({
      resources: docks,
      blocks: [
        {
          id: 'b1',
          resource_id: docks[1]!.id,
          starts_on: DAY,
          ends_on: DAY,
          start_minute: 540,
          end_minute: 660,
          reason: 'Inventario',
        },
      ],
      bookings: [
        current,
        {
          ...booking,
          id: '00000000-0000-0000-0000-0000000000d2',
          calendar_color: 'amber',
          resource_id: docks[2]!.id,
          subject: 'Carga Demo',
          end_at: `${DAY}T11:00:00-04:00`,
          status: 'completed',
          steps: [],
          affected: false,
        },
      ],
    })
  })
}

for (const scheme of ['light', 'dark'] as const) {
  test(`atiende desde la agenda (${scheme})`, async ({ page }, { project }) => {
    const phone = project.name.endsWith('phone')
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await mockAgenda(page)
    await page.goto(`/agenda?dia=${DAY}`)
    await expect(page.getByText('Bloqueado: Inventario')).toBeVisible()
    await expectAccessible(page)

    const card = page.getByRole('button', { name: /^09:00 – 09:15.*Transportes/ })
    if (!phone) {
      expect((await card.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      await card.press('Enter')
      await expect(page.getByRole('dialog')).toBeVisible()
      await expectAccessible(page)
      await page.keyboard.press('Escape')
      await expect(card).toBeFocused()
      await card.press('Enter')
    }
    await page.getByRole('button', { name: /^Llegó: Transportes/ }).click()
    await expect(page.getByText('Llegada registrada.')).toBeVisible()
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Deshacer' }).click()
    await expect(page.getByText('Se deshizo el último paso.')).toBeVisible()
  })

  test(`recorre la semana (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await mockAgenda(page)
    await page.goto(`/agenda?dia=${DAY}`)
    await page.getByRole('button', { name: 'Semana', exact: true }).click()
    await expect(page.getByRole('button', { name: /Carga Demo/ })).toBeVisible()
    await expectAccessible(page)
    await page.getByRole('button', { name: /Carga Demo/ }).press('Enter')
    await expect(page.getByRole('dialog').getByRole('link', { name: 'Carga Demo' })).toBeVisible()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Semana siguiente' }).click()
    await expect(page).toHaveURL(/dia=2090-05-18&vista=semana/)
    await page.goBack()
    await page.getByRole('button', { name: /^jueves/ }).click()
    await expect(page.getByRole('heading', { name: /11 de mayo de 2090/ })).toBeVisible()
  })
}
