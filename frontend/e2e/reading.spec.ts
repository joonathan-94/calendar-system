import { expect, test } from '@playwright/test'

import { expectAccessible } from './accessibility'
import { baseBranding } from './branding'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/branding', (route) => route.fulfill({ json: baseBranding }))
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({
      status: 401,
      json: { status: 401, code: 'UNAUTHENTICATED', title: '' },
    }),
  )
})

for (const scheme of ['light', 'dark'] as const) {
  test(`colores cálidos, alto contraste y letra muy grande en tema ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await page.goto('/login')
    const button = page.getByRole('button', { name: 'Lectura y colores' })
    const html = page.locator('html')
    await button.click()
    const panel = page.getByRole('group', { name: 'Lectura y colores' })
    const size = () => page.locator('body').evaluate((body) => getComputedStyle(body).fontSize)
    expect(await size()).toBe('15px')

    await panel.getByText('Muy grande').click()
    await panel.getByText('Cálidos').click()
    await expectAccessible(page)
    await panel.getByText('Alto').click()
    await expectAccessible(page)
    expect(await size()).toBe('19.5px')
    await page.keyboard.press('Escape')
    await expect(panel).toBeHidden()
    await expect(button).toBeFocused()

    // Sin los módulos de la aplicación, solo actúa theme-init.js.
    await page.route('**/assets/*.js', (route) => route.abort())
    await page.reload()
    await expect(html).toHaveAttribute('data-size', 'xlarge')
    await expect(html).toHaveAttribute('data-tone', 'warm')
    await expect(html).toHaveAttribute('data-contrast', 'high')
    expect(await size()).toBe('19.5px')
  })
}
