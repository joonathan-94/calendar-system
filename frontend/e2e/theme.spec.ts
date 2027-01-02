import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// La API se simula: estas pruebas verifican la interfaz.
test.beforeEach(async ({ page }) => {
  await page.route('**/health/ready', (route) => route.fulfill({ json: { status: 'ok' } }))
})

const theme = (page: Page) => page.locator('html').getAttribute('data-theme')

for (const scheme of ['light', 'dark'] as const) {
  test(`tema ${scheme}: sin desbordes y con contraste AA`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await page.goto('/estado')
    await expect(page.getByText('El servicio está disponible.')).toBeVisible()

    expect(await theme(page)).toBe(scheme)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations).toEqual([])
  })
}

test('el tema elegido está aplicado antes de cargar la aplicación', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/estado')
  await page.getByText('Oscuro').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  // Sin los módulos de la aplicación, solo actúa theme-init.js.
  await page.route('**/assets/*.js', (route) => route.abort())
  await page.reload()

  expect(await theme(page)).toBe('dark')
})

test('el tema cambia sin View Transitions', async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(Document.prototype, 'startViewTransition')
  })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/estado')
  await page.getByText('Oscuro').click()

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})
