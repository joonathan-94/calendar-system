import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from './accessibility'
import { baseBranding } from './branding'

const CALENDAR = '00000000-0000-0000-0000-00000000000c'
const BOOKING = '00000000-0000-0000-0000-0000000000d1'
const dock = {
  id: '00000000-0000-0000-0000-00000000000a',
  name: 'Andén 1',
  location: 'Bodega Sur con un nombre bastante extenso',
  timezone: null,
  is_active: true,
  has_schedule: true,
}
const calendar = {
  id: CALENDAR,
  name: 'Retiro de carga',
  subject_label: 'Transportista',
  block_minutes: 30,
  max_blocks: 4,
  is_active: true,
  resource_ids: [dock.id],
}
const fields = [
  { key: 'patente', label: 'Patente del vehículo', type: 'text', required: true, options: null },
  {
    key: 'carga',
    label: 'Tipo de carga',
    type: 'select',
    required: false,
    options: [{ value: 'granel', label: 'Granel', is_active: true }],
  },
  { key: 'grua', label: 'Necesita grúa', type: 'boolean', required: false, options: null },
].map((field, index) => ({
  ...field,
  id: `00000000-0000-0000-0000-0000000000f${index}`,
  show_in_summary: false,
  visible_on_display: false,
  is_active: true,
}))

type Booking = Record<string, unknown> & { version: number }

const STEPS: Record<string, [event: string, changes: object]> = {
  [`/bookings/${BOOKING}/arrive`]: [
    'arrived',
    { arrived_at: '2090-05-11T08:55:00-04:00', steps: ['start', 'undo-step'] },
  ],
  [`/bookings/${BOOKING}/start`]: [
    'started',
    { service_started_at: '2090-05-11T09:00:00-04:00', steps: ['complete', 'undo-step'] },
  ],
  [`/bookings/${BOOKING}/complete`]: ['completed', { status: 'completed', steps: [] }],
}

async function mockBookings(page: Page) {
  let booking: Booking | null = null
  const events: object[] = []
  const log = (event_type: string, previous_values = {}) =>
    events.push({
      event_type,
      actor_name: 'Ana Ficticia',
      occurred_at: '2090-05-01T12:00:00Z',
      previous_values,
      reason: event_type === 'cancelled' ? 'Camión en panne' : null,
      outside_window: false,
    })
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
          role: 'operator',
          must_change_password: false,
        },
        permissions: [
          'catalog.read',
          'slots.read',
          'bookings.create',
          'bookings.read_own',
          'bookings.read_all',
          'bookings.history',
          'bookings.close',
        ],
        company: { name: 'Empresa Ficticia', timezone: 'America/Santiago' },
        version: '0.1.0',
        csrf_token: 'x',
        password_min_length: 12,
      })
    }
    if (path === '/resources') return json({ items: [dock], total: 1 })
    if (path === '/calendars') return json({ items: [calendar], total: 1 })
    if (path.endsWith('/fields')) return json({ fields })
    if (path.endsWith('slots')) {
      const hours = path.endsWith('next-slots') ? ['09', '10'] : []
      const items = hours.map((hour) => ({
        resource_id: dock.id,
        timezone: 'America/Santiago',
        start_at: `2090-05-11T${hour}:00:00-04:00`,
        end_at: `2090-05-11T${hour}:30:00-04:00`,
      }))
      return json({ items })
    }
    if (path.endsWith('/events')) return json({ items: events })
    if (path === '/bookings/affected') {
      return json({ items: booking ? [booking] : [], total: booking ? 1 : 0 })
    }
    if (path === '/bookings' && request.method() === 'GET') {
      return json({ items: booking ? [booking] : [], total: booking ? 1 : 0 })
    }
    if (request.method() !== 'GET') {
      const sent = request.postDataJSON() as Record<string, unknown>
      if (path.endsWith('/cancel')) {
        log('cancelled')
        booking = { ...booking!, status: 'cancelled', version: 9 }
      } else if (path in STEPS) {
        const [event, changes] = STEPS[path]!
        log(event)
        booking = { ...booking!, ...changes, version: booking!.version + 1 }
      } else {
        const before = booking
        log(before ? 'rescheduled' : 'created', before ?? {})
        booking = {
          id: BOOKING,
          calendar_name: calendar.name,
          calendar_color: 'teal',
          subject_label: calendar.subject_label,
          resource_name: dock.name,
          resource_location: dock.location,
          timezone: 'America/Santiago',
          status: 'confirmed',
          requested_by: 'Ana Ficticia',
          arrived_at: null,
          service_started_at: null,
          steps: ['arrive', 'start'],
          change_closes_at: '2090-05-10T09:00:00-04:00',
          ...before,
          ...sent,
          version: (before?.version ?? 0) + 1,
          end_at: String(sent.start_at).replace(':00:00-', ':30:00-'),
        }
      }
    }
    return json(booking!)
  })
}

for (const scheme of ['light', 'dark'] as const) {
  test(`reserva un horario (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await mockBookings(page)
    await page.goto('/reservas')
    await expect(page.getByText('No hay reservas en esas fechas.')).toBeVisible()
    await page.getByRole('link', { name: 'Nueva reserva' }).click()
    await expect(
      page.getByRole('button', { name: /11 de mayo de 2090.*09:00 – 09:30/ }),
    ).toBeVisible()
    await expectAccessible(page)
    await page.getByRole('button', { name: /Elegir .*09:00/ }).press('Enter')
    await page.getByLabel('Transportista').fill('Transportes Ficticios')
    await page.getByLabel('Patente del vehículo').fill('AB12')
    await page.getByLabel('Tipo de carga').selectOption('Granel')
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Reservar', exact: true }).click()

    await expect(page.getByText('Reserva confirmada.')).toBeVisible()
    await expect(page.getByText('Granel')).toBeVisible()
    await page.getByRole('link', { name: 'Ver reservas' }).click()
    await expect(page.getByRole('link', { name: 'Transportes Ficticios' })).toBeVisible()
    await expectAccessible(page)
  })

  test(`cambia el horario y cancela (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await mockBookings(page)
    await page.goto('/reservas/nueva')
    await page.getByRole('button', { name: /Elegir .*09:00/ }).click()
    await page.getByLabel('Transportista').fill('Transportes Ficticios')
    await page.getByLabel('Patente del vehículo').fill('AB12')
    await page.getByRole('button', { name: 'Reservar', exact: true }).click()

    await page.getByRole('button', { name: 'Cambiar horario' }).click()
    await page.getByRole('button', { name: /Elegir .*10:00/ }).click()
    await expect(page.getByText('Después')).toBeVisible()
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Confirmar cambio' }).click()
    await expect(page.getByText(/^Antes: .*09:00 – 09:30/)).toBeVisible()

    await page.getByRole('button', { name: 'Cancelar reserva' }).click()
    await page.getByRole('button', { name: 'Sí, cancelar' }).click()
    await expect(page.getByText('Motivo: Camión en panne')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Cancelar reserva' })).toHaveCount(0)
    await expectAccessible(page)
  })

  test(`atiende y termina (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await mockBookings(page)
    await page.goto('/reservas/nueva')
    await page.getByRole('button', { name: /Elegir .*09:00/ }).click()
    await page.getByLabel('Transportista').fill('Transportes Ficticios')
    await page.getByLabel('Patente del vehículo').fill('AB12')
    await page.getByRole('button', { name: 'Reservar', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Copiar confirmación' })).toBeVisible()

    await page.getByRole('button', { name: 'Llegó' }).press('Enter')
    await expect(page.getByText('Llegada registrada.')).toBeVisible()
    await expectAccessible(page)
    await page.getByRole('link', { name: 'Ver reservas' }).click()
    await expect(page.getByText('Hay 1 reserva confirmada en un horario')).toBeVisible()
    await expectAccessible(page)
    await page.getByRole('link', { name: 'Revisar reservas afectadas' }).click()
    await expect(page.getByRole('heading', { name: 'Reservas afectadas' })).toBeVisible()
    await expectAccessible(page)
    await page.getByRole('link', { name: 'Transportes Ficticios' }).click()

    await page.getByRole('button', { name: 'Iniciar atención' }).click()
    await expect(page.getByText('En atención')).toBeVisible()
    await page.getByRole('button', { name: 'Terminar' }).click()
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Sí, terminar' }).click()
    await expect(page.getByText('Reserva completada.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Cambiar horario' })).toHaveCount(0)
  })
}
