import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from './accessibility'
import { calendarDefaults } from './defaults'
import { baseBranding } from './branding'

const LOGO =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

/** Empresa ficticia con una marca editable en memoria. */
async function mockCompany(page: Page, accent_color: string | null = null) {
  let branding: Record<string, unknown> = {
    ...baseBranding,
    accent_color,
    show_logo_on_display: true,
  }
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/api/v1', '')
    if (path === '/auth/me') {
      return route.fulfill({
        json: {
          user: {
            id: '00000000-0000-0000-0000-000000000001',
            username: 'ana.ficticia',
            full_name: 'Ana Ficticia',
            role: 'admin',
            must_change_password: false,
          },
          permissions: ['settings.manage', 'users.manage'],
          company: { name: 'Empresa Ficticia', timezone: 'America/Santiago' },
          version: '0.1.0',
          csrf_token: 'x',
          password_min_length: 12,
        },
      })
    }
    if (path === '/calendar-defaults') return route.fulfill({ json: calendarDefaults })
    if (path.startsWith('/branding/assets')) {
      return route.fulfill({ contentType: 'image/png', body: Buffer.from(LOGO, 'base64') })
    }
    if (request.method() === 'PATCH') {
      branding = { ...branding, ...(request.postDataJSON() as object) }
    }
    if (request.method() === 'PUT') {
      branding.logo_light_url = '/api/v1/branding/assets/logo_light?v=1'
    }
    return route.fulfill({ json: branding })
  })
}

for (const scheme of ['light', 'dark'] as const) {
  // Amarillo puro: el caso más difícil sobre fondo claro; azul marino, sobre el oscuro.
  for (const color of ['#ffff00', '#000080']) {
    test(`la marca ${color} es legible en tema ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await mockCompany(page, color)
      await page.goto('/admin/empresa')
      await expect(page.getByText('El tono se ajustará')).toBeVisible()
      await expectAccessible(page)

      await page.getByRole('button', { name: /Ayuda/ }).click()
      await expect(page.getByRole('heading', { name: 'Empresa y apariencia' })).toBeFocused()
      await expectAccessible(page)
    })
  }
}

test('configura la apariencia y se aplica al guardar', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await mockCompany(page)
  await page.goto('/admin/empresa')
  await page
    .getByLabel('Elegir imagen: Logo para tema claro')
    .setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(LOGO, 'base64') })
  await page.getByRole('button', { name: 'Rojo' }).click()
  const accent = () =>
    page.evaluate(() => document.documentElement.style.getPropertyValue('--brand-light'))
  expect(await accent()).toBe('')
  const logo = page.locator('header, aside').getByRole('img')
  await expect(logo).toHaveCount(0)

  await page.getByRole('button', { name: 'Guardar apariencia' }).click()

  await expect(page.getByText('Cambios guardados.')).toBeVisible()
  await expect(logo).toHaveAccessibleName('Empresa Ficticia')
  expect(await accent()).toBe('#be123c')
})

test('la ayuda conserva el formulario y se cierra con Escape', async ({ page, viewport }) => {
  await mockCompany(page)
  await page.goto('/admin/empresa')
  const name = page.getByLabel('Nombre de la empresa')
  await name.fill('Nombre a medias')
  const help = page.getByRole('button', { name: /Ayuda/ })
  await help.press('Enter')

  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  const width = (await dialog.boundingBox())!.width
  if (viewport!.width < 1024) {
    expect(width).toBeCloseTo(viewport!.width, 0)
  } else {
    // Panel lateral: la página se sigue usando con la ayuda abierta.
    expect(width).toBeLessThan(viewport!.width / 2)
    await name.fill('Otro nombre')
    await dialog.getByRole('button', { name: 'Todos los temas' }).focus()
  }
  await dialog.getByRole('button', { name: 'Todos los temas' }).press('Enter')
  await expectAccessible(page)
  await page.keyboard.press('Escape')

  await expect(dialog).toBeHidden()
  await expect(help).toBeFocused()
  await expect(name).toHaveValue(viewport!.width < 1024 ? 'Nombre a medias' : 'Otro nombre')
})

test('el manual se busca, se lee y se imprime completo', async ({ page }) => {
  await mockCompany(page)
  await page.goto('/ayuda')
  await page.getByLabel('Buscar en la ayuda').fill('contrasena temporal')
  await expectAccessible(page)
  await page.getByRole('link', { name: 'Usuarios y roles' }).click()
  await expect(page.getByRole('heading', { name: 'Usuarios y roles' })).toBeFocused()
  await expectAccessible(page)

  await page.goto('/ayuda')
  await page.emulateMedia({ media: 'print', colorScheme: 'dark' })
  await expect(page.getByRole('article')).toHaveCount(9)
  await expect(page.getByRole('article').first()).toBeVisible()
  await expect(page.getByRole('button', { name: /^Menú de/ })).toBeHidden()
  await expectAccessible(page)
})
