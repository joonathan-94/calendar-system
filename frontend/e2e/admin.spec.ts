import { expect, test } from '@playwright/test'

import { expectAccessible } from './accessibility'
import { baseBranding } from './branding'

const user = (id: number, full_name: string, role: string, is_active = true) => ({
  id: `00000000-0000-0000-0000-00000000000${id}`,
  username: `persona.con.nombre.de.usuario.extenso.${id}`,
  full_name,
  role,
  is_active,
  must_change_password: false,
  created_at: '2026-05-11T12:00:00Z',
})

const branding = { ...baseBranding, show_logo_on_display: true }

for (const scheme of ['light', 'dark'] as const) {
  test(`administra usuarios y empresa (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    const admin = user(1, 'Ana Ficticia', 'admin')
    const items = [admin, user(2, 'Luis Ficticio', 'operator', false)]
    await page.route('**/api/v1/**', async (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/api/v1', '')
      if (path === '/auth/me') {
        return route.fulfill({
          json: {
            user: admin,
            permissions: ['settings.manage', 'users.manage'],
            company: { name: 'Empresa Ficticia', timezone: 'America/Santiago' },
            version: '0.1.0',
            csrf_token: 'x',
          },
        })
      }
      if (path.includes('/branding')) return route.fulfill({ json: branding })
      if (path === '/settings') return route.fulfill({ json: request.postDataJSON() as object })
      if (request.method() === 'POST') {
        const created = user(3, 'Eva Ficticia', 'viewer')
        items.push(created)
        return route.fulfill({
          status: 201,
          json: { user: created, temporary_password: 'abcd-efgh-jkmn-pqrs' },
        })
      }
      return route.fulfill({ json: { items, total: items.length } })
    })

    await page.goto('/')
    await page.getByRole('link', { name: 'Usuarios' }).click()
    await expect(page.getByText('Luis Ficticio')).toBeVisible()
    await expectAccessible(page)

    await page.getByRole('button', { name: 'Nuevo usuario' }).click()
    await expectAccessible(page)
    await page.getByLabel('Nombre completo').fill('Eva Ficticia')
    await expect(page.getByLabel('Nombre de usuario')).toHaveValue('eva.ficticia')
    await page.getByLabel('Rol').selectOption('viewer')
    await page.getByRole('button', { name: 'Crear usuario' }).click()
    await expect(page.getByText('abcd-efgh-jkmn-pqrs')).toBeVisible()
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Listo' }).click()

    await page.getByRole('button', { name: 'Editar Eva Ficticia' }).click()
    await page.getByRole('button', { name: 'Restablecer contraseña' }).click()
    await expectAccessible(page)

    await page.getByRole('link', { name: 'Empresa' }).click()
    await page.getByLabel('Zona horaria').selectOption('America/Punta_Arenas')
    await page.getByRole('button', { name: 'Guardar', exact: true }).click()
    await expect(page.getByText('Cambios guardados.')).toBeVisible()
    await expectAccessible(page)
  })
}
