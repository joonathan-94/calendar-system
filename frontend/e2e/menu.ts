import { expect, type Page } from '@playwright/test'

/** Elige una pantalla del menú, que en el teléfono es un cajón. */
export async function goTo(page: Page, name: string) {
  await expect(page.getByRole('button', { name: /^Menú de/ })).toBeVisible()
  const open = page.getByRole('button', { name: 'Abrir menú' })
  if (await open.isVisible()) await open.click()
  await page.getByRole('navigation').getByRole('link', { name, exact: true }).click()
}
