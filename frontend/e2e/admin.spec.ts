import { expect, test } from '@playwright/test'

import { expectAccessible } from './accessibility'
import { baseBranding } from './branding'
import { calendarDefaults } from './defaults'
import { goTo } from './menu'

const user = (id: number, full_name: string, role: string, is_active = true) => ({
  id: `00000000-0000-0000-0000-00000000000${id}`,
  username: `persona.con.nombre.de.usuario.extenso.${id}`,
  full_name,
  role,
  is_active,
  must_change_password: false,
  created_at: '2026-05-11T12:00:00Z',
  custom_role_id: null,
  role_name: null,
  last_login_at: '2026-05-11T12:00:00Z',
  locked_until: null as string | null,
})

const roles = {
  system: [{ role: 'admin', permissions: ['users.manage'], users: 1 }],
  custom: [
    {
      id: '00000000-0000-0000-0000-00000000000a',
      name: 'Recepción de mercadería y control de acceso',
      description: 'Registra llegadas en portería.',
      permissions: ['catalog.read', 'bookings.read_own', 'bookings.read_all'],
      users: 0,
    },
  ],
  assignable: ['bookings.read_own', 'bookings.read_all', 'catalog.read', 'reports.read'],
  requirements: [{ permission: 'reports.read', requires: ['bookings.read_all'] }],
}

const branding = { ...baseBranding, show_logo_on_display: true }

const rules = {
  password_min_length: 12,
  max_failed_logins: 5,
  lock_minutes: 15,
  session_idle_minutes: 120,
  session_ttl_hours: 12,
  display_session_days: 30,
}
const sessions = [
  {
    id: '00000000-0000-0000-0000-0000000000s1',
    username: 'persona.con.nombre.de.usuario.extenso.2',
    full_name: 'Luis Ficticio',
    ip_address: '2001:db8:85a3:8d3:1319:8a2e:370:7348',
    user_agent: 'Mozilla/5.0 (Windows NT 10.0) Firefox/130.0',
    created_at: '2026-05-11T12:00:00Z',
    last_seen_at: '2026-05-11T12:05:00Z',
    current: false,
  },
]
const events = [
  {
    id: 1,
    at: '2026-05-11T12:00:00Z',
    action: 'login_failed',
    actor: null,
    target: 'persona.con.nombre.de.usuario.extenso.2',
    ip_address: '2001:db8:85a3:8d3:1319:8a2e:370:7348',
  },
]

for (const scheme of ['light', 'dark'] as const) {
  test(`administra usuarios y empresa (${scheme})`, async ({ page }) => {
    // Recorre cinco pantallas; en Firefox, con el equipo ocupado, pasa de 30 segundos.
    test.slow()
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    const admin = user(1, 'Ana Ficticia', 'admin')
    const locked = { ...user(2, 'Luis Ficticio', 'operator', false) }
    locked.locked_until = '2026-05-11T12:15:00Z'
    const items = [admin, locked]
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
            password_min_length: 12,
          },
        })
      }
      if (path.includes('/branding')) return route.fulfill({ json: branding })
      if (path === '/settings') return route.fulfill({ json: request.postDataJSON() as object })
      if (path === '/roles' && request.method() === 'GET') return route.fulfill({ json: roles })
      if (path === '/calendar-defaults') return route.fulfill({ json: calendarDefaults })
      if (path === '/settings/security') return route.fulfill({ json: rules })
      if (path === '/sessions') return route.fulfill({ json: { items: sessions } })
      if (path === '/activity') return route.fulfill({ json: { items: events, total: 1 } })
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
    await goTo(page, 'Usuarios')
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

    await goTo(page, 'Roles')
    await expect(page.getByRole('heading', { name: 'Roles propios' })).toBeVisible()
    await page.getByText('Ver permisos').first().click()
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Nuevo rol' }).click()
    await page.getByLabel('Ver y exportar reportes').check()
    await expect(page.getByLabel('Ver la agenda y todas las reservas')).toBeDisabled()
    await expectAccessible(page)

    await goTo(page, 'Empresa')
    await page.getByLabel('Zona horaria').selectOption('America/Punta_Arenas')
    await page.getByRole('button', { name: 'Guardar', exact: true }).click()
    await expect(page.getByText('Cambios guardados.')).toBeVisible()
    await expectAccessible(page)

    await goTo(page, 'Seguridad')
    await expect(page.getByText('Firefox en Windows', { exact: false })).toBeVisible()
    await expect(page.getByLabel('Largo mínimo de la contraseña')).toHaveValue('12')
    await expectAccessible(page)

    await goTo(page, 'Actividad')
    await expect(page.getByRole('listitem').getByText('Ingreso fallido')).toBeVisible()
    await expectAccessible(page)
  })
}
