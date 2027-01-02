import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from './accessibility'
import { baseBranding } from './branding'
import { calendarDefaults } from './defaults'
import { goTo } from './menu'

const RESOURCE = '00000000-0000-0000-0000-00000000000a'
const CALENDAR = '00000000-0000-0000-0000-00000000000c'
type Item = Record<string, unknown>
const template = {
  key: 'warehouse_delivery',
  category: 'logistics',
  title: 'Entrega de mercadería en bodega',
  summary: 'Proveedores y transportistas que llevan carga a su bodega.',
  calendar: {
    name: 'Entrega de mercadería',
    description: null,
    subject_label: 'Proveedor o transportista',
    color: 'blue',
    block_minutes: 30,
    slot_step_minutes: 30,
    buffer_minutes: 0,
    max_blocks: 6,
  },
  fields: [{ label: 'Patente del vehículo' }, { label: 'Tipo de carga' }],
  resources: ['Andén 1', 'Andén 2'],
  schedule: [{ weekdays: [1, 2, 3, 4, 5], start_minute: 480, end_minute: 780 }],
}

/** Catálogo vacío en memoria; las reglas reales se prueban en backend/tests. */
const calendar: Item = {
  ...template.calendar,
  id: CALENDAR,
  name: 'Consulta',
  resource_ids: [],
  is_active: true,
}

async function mockCatalog(page: Page, calendars: Item[] = []) {
  const resources: Item[] = []
  let windows: unknown[] = []
  let fields: Item[] = []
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
        password_min_length: 12,
      })
    }
    if (path.endsWith('/availability')) {
      if (method === 'PUT') ({ windows } = request.postDataJSON() as { windows: unknown[] })
      if (resources[0]) resources[0].has_schedule = windows.length > 0
      return json({ windows })
    }
    if (path === '/calendar-defaults') return json(calendarDefaults)
    if (path === '/calendar-templates') return json({ items: [template] })
    if (path.endsWith('/fields')) {
      if (method === 'PUT') {
        const sent = request.postDataJSON() as { fields: Item[] }
        fields = sent.fields.map((field, index) => ({
          ...field,
          id: `00000000-0000-0000-0000-0000000000f${index}`,
          key: `campo_${index}`,
          options: (field.options as string[]).map((label) => ({
            value: label,
            label,
            is_active: true,
          })),
        }))
      }
      return json({ fields })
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

    await goTo(page, 'Calendarios')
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

  test(`edita el formulario de un calendario (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await mockCatalog(page, [calendar])
    await page.goto('/admin/calendarios')
    await page.getByRole('button', { name: 'Formulario Consulta' }).click()
    for (const label of ['Patente', 'Tipo de carga con un nombre bastante extenso']) {
      await page.getByRole('button', { name: 'Agregar campo' }).click()
      await page.getByLabel('Nombre del campo').last().fill(label)
    }
    await page.getByLabel('Tipo de dato').last().selectOption('select')
    await page.getByLabel('Opciones').fill('Granel\nRefrigerada')
    await page.getByLabel('Mostrar en la pantalla de sala').last().check()
    const up = page.getByRole('button', { name: 'Subir: Tipo' })
    await up.press('Enter')
    await expect(up).toBeFocused()
    await expect(page.getByLabel('Nombre del campo').last()).toHaveValue('Patente')
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Guardar formulario' }).click()
    await expect(page.getByText('Cambios guardados.')).toBeVisible()
    await page.getByRole('button', { name: 'Quitar campo: Patente' }).click()
    await expect(page.getByText('Campos quitados')).toBeVisible()
    await expectAccessible(page)
  })

  test(`elige una plantilla (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await mockCatalog(page)
    await page.goto('/admin/calendarios')
    await page.getByRole('button', { name: 'Usar una plantilla' }).click()
    await expect(page.getByRole('heading', { name: 'Logística' })).toBeVisible()
    await expectAccessible(page)
    await page.getByRole('button', { name: /Elegir Entrega/ }).click()
    await expect(page.getByText('Reservas de 30 minutos a 3 horas')).toBeVisible()
    await expect(page.getByLabel('Crear recursos nuevos')).toHaveValue('Andén 1\nAndén 2')
    await expectAccessible(page)
  })
}
