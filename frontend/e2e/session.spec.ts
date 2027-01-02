import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from './accessibility'
import { baseBranding } from './branding'

const PASSWORD = 'correcto caballo 42'

/** Simula la API de sesión; el servidor real se prueba en backend/tests. */
async function mockSession(page: Page) {
  let signedIn = false
  let mustChange = true
  const me = () => ({
    user: {
      id: '00000000-0000-0000-0000-000000000001',
      username: 'ana.con.un.nombre.de.usuario.muy.extenso',
      full_name: 'Ana Ficticia',
      role: 'operator',
      must_change_password: mustChange,
    },
    permissions: [],
    company: { name: 'Empresa Ficticia de Nombre Extenso', timezone: 'America/Santiago' },
    version: '0.1.0',
    csrf_token: 'x',
    password_min_length: 12,
  })
  const unauthorized = (code: string) => ({ status: 401, json: { status: 401, code, title: '' } })
  await page.route('**/api/v1/branding', (route) => route.fulfill({ json: baseBranding }))
  await page.route('**/api/v1/auth/sessions', (route) => route.fulfill({ json: { items: [] } }))
  await page.route('**/api/v1/auth/*', async (route) => {
    const action = route.request().url().split('/').pop()
    if (action === 'login') {
      const { password } = route.request().postDataJSON() as { password: string }
      signedIn = password === PASSWORD
      return route.fulfill(signedIn ? { json: me() } : unauthorized('INVALID_CREDENTIALS'))
    }
    if (action === 'me') return route.fulfill(signedIn ? { json: me() } : unauthorized('NO'))
    if (action === 'password') mustChange = false
    if (action === 'logout') signedIn = false
    return route.fulfill({ status: 204 })
  })
}

for (const scheme of ['light', 'dark'] as const) {
  test(`ingreso, contraseña temporal y cierre con teclado (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await mockSession(page)
    await page.goto('/')
    await expect(page).toHaveURL('/login')

    await page.getByLabel('Usuario').fill('ana.ficticia')
    await page.getByLabel('Contraseña', { exact: true }).fill('incorrecta')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('alert')).toContainText('no son correctos')
    await expectAccessible(page)

    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: 'Cree su contraseña' })).toBeVisible()
    await expectAccessible(page)

    await page.getByLabel('Contraseña actual').fill(PASSWORD)
    await page.getByLabel('Contraseña nueva', { exact: true }).fill('otra frase larga 77')
    await page.getByLabel('Repita la contraseña nueva').fill('otra frase larga 77')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: 'Mi cuenta' })).toBeVisible()
    await expectAccessible(page)

    await page.getByRole('button', { name: /^Menú de/ }).press('Enter')
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Cerrar sesión' }).press('Enter')
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible()
  })
}
