import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from './accessibility'
import { baseBranding } from './branding'

const entry = {
  id: 'e1',
  resource_name: 'Andén 1',
  resource_location: 'Bodega Sur con un nombre bastante extenso',
  timezone: 'America/Santiago',
  start_at: '2090-05-11T09:00:00-04:00',
  end_at: '2090-05-11T09:30:00-04:00',
  progress: 'in_service',
  subject: 'Transportes Ficticios con un nombre bastante extenso',
  details: [{ label: 'Patente', type: 'text', value: 'AB12' }],
}
const next = (index: number) => ({
  ...entry,
  id: `n${index}`,
  start_at: `2090-05-11T${10 + index}:00:00-04:00`,
  end_at: `2090-05-11T${10 + index}:30:00-04:00`,
  progress: index === 0 ? 'arrived' : null,
  subject: index === 1 ? null : entry.subject,
})

async function mockDisplay(page: Page, permissions = ['display.read']) {
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    if (path === '/branding') return route.fulfill({ json: baseBranding })
    if (path === '/auth/me') {
      return route.fulfill({
        json: {
          user: {
            id: 'a1',
            username: 'sala.ficticia',
            full_name: 'Sala Ficticia',
            role: 'viewer',
            must_change_password: false,
          },
          permissions,
          company: { name: 'Empresa Ficticia', timezone: 'America/Santiago' },
          version: '0.1.0',
          csrf_token: 'x',
          password_min_length: 12,
        },
      })
    }
    if (path === '/auth/sessions') return route.fulfill({ json: { items: [] } })
    if (path !== '/display') return route.fulfill({ json: { items: [], total: 0 } })
    return route.fulfill({
      json: {
        now: '2090-05-11T09:05:30-04:00',
        version: '0.1.0',
        show_logo: true,
        calendars: [{ id: 'c1', name: 'Retiro de carga' }],
        resources: [{ id: 'r1', name: 'Andén 1', location: null }],
        entries: [entry, ...Array.from({ length: 6 }, (_, index) => next(index))],
      },
    })
  })
}

for (const scheme of ['light', 'dark'] as const) {
  test(`la pantalla de sala se lee y se configura (${scheme})`, async ({ page }, { project }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await mockDisplay(page)
    await page.goto('/')
    await expect(page.getByText('En atención')).toBeVisible()
    await expect(page.getByText('09:05')).toBeVisible()
    await expectAccessible(page)

    await page.getByRole('button', { name: 'Opciones' }).click()
    await page.getByLabel('Calendario').selectOption('Retiro de carga')
    await page.getByLabel('Fondo claro').click()
    await expect(page).toHaveURL(/calendario=c1&fondo=claro/)
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Ayuda' }).click()
    await expect(page.getByText('Usar la pantalla de sala')).toBeVisible()
    await expectAccessible(page)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Ayuda' })).toBeFocused()

    if (project.name.endsWith('desktop')) {
      await page.setViewportSize({ width: 1920, height: 1080 })
      // En un televisor se ven todas, sin que nadie deba desplazarla.
      await page.getByRole('button', { name: 'Opciones' }).click()
      await page.evaluate(() => window.scrollTo(0, 0))
      await expect(page.getByText('15:00 – 15:30')).toBeInViewport({ ratio: 1 })
      await expectAccessible(page)
    }
  })
}

test('se llega al contenido con el teclado sin recorrer el menú', async ({ page }) => {
  await mockDisplay(page, ['bookings.read_own', 'bookings.create'])
  await page.goto('/cuenta')
  await expect(page.getByRole('button', { name: /^Menú de/ })).toBeVisible()
  await page.locator('body').press('Tab')
  const skip = page.getByRole('link', { name: 'Saltar al contenido' })
  // WebKit solo recorre los enlaces con Tab si así lo configura la persona.
  await skip.focus()
  await expect(skip).toBeVisible()
  await expectAccessible(page)
  await skip.press('Enter')
  await expect(page.locator('main')).toBeFocused()
})

for (const motion of ['reduce', 'no-preference'] as const) {
  test(`RNF-11: con movimiento ${motion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion })
    await mockDisplay(page, ['bookings.read_own', 'display.read'])
    await page.goto('/reservas')
    await page.getByRole('button', { name: 'Ayuda' }).click()
    const panel = page.getByRole('dialog')
    await expect(panel).toBeVisible()
    const animation = await panel.evaluate((element) => getComputedStyle(element).animationName)
    expect(animation).toBe(motion === 'reduce' ? 'none' : 'slide')
    await page.goto('/pantalla')
    const drift = page.locator('.drift')
    await expect(drift).toBeVisible()
    expect(await drift.evaluate((element) => getComputedStyle(element).animationName)).toBe(
      motion === 'reduce' ? 'none' : 'drift',
    )
  })
}
