import { lazy, type ComponentType } from 'react'

import type { Me } from '../shared/api/client'

/** Cada pantalla se descarga cuando hace falta; `preload` la adelanta. */
function page<Props extends object>(load: () => Promise<ComponentType<Props>>) {
  return Object.assign(
    lazy(async () => ({ default: await load() })),
    { preload: () => void load().catch(() => {}) },
  )
}

export const HomePage = page(async () => (await import('../features/home/HomePage')).HomePage)
export const ReportsPage = page(
  async () => (await import('../features/reports/ReportsPage')).ReportsPage,
)
export const AgendaPage = page(
  async () => (await import('../features/agenda/AgendaPage')).AgendaPage,
)
export const BookingsPage = page(
  async () => (await import('../features/bookings/BookingsPage')).BookingsPage,
)
export const BookingPage = page(
  async () => (await import('../features/bookings/BookingPage')).BookingPage,
)
export const NewBookingPage = page(
  async () => (await import('../features/bookings/NewBookingPage')).NewBookingPage,
)
export const AffectedPage = page(
  async () => (await import('../features/bookings/AffectedPage')).AffectedPage,
)
export const DisplayPage = page(
  async () => (await import('../features/display/DisplayPage')).DisplayPage,
)
export const CalendarsPage = page(
  async () => (await import('../features/catalog/CalendarsPage')).CalendarsPage,
)
export const ResourcesPage = page(
  async () => (await import('../features/catalog/ResourcesPage')).ResourcesPage,
)
export const BlocksPage = page(
  async () => (await import('../features/blocks/BlocksPage')).BlocksPage,
)
export const UsersPage = page(async () => (await import('../features/users/UsersPage')).UsersPage)
export const RolesPage = page(async () => (await import('../features/users/RolesPage')).RolesPage)
export const SecurityPage = page(
  async () => (await import('../features/security/SecurityPage')).SecurityPage,
)
export const ActivityPage = page(
  async () => (await import('../features/security/ActivityPage')).ActivityPage,
)
export const CompanyPage = page(
  async () => (await import('../features/company/CompanyPage')).CompanyPage,
)
export const AccountPage = page(
  async () => (await import('../features/account/AccountPage')).AccountPage,
)
export const StatusPage = page(
  async () => (await import('../features/status/StatusPage')).StatusPage,
)
export const HelpPage = page(async () => (await import('../features/help/HelpPage')).HelpPage)
export const HelpPanel = page(async () => (await import('../features/help/HelpPanel')).HelpPanel)

type Permission = Me['permissions'][number]

/** Qué pantalla abre cada dirección del menú y con qué permiso. */
const MENU: [path: string, permission: Permission | null, page: { preload: () => void }][] = [
  ['/inicio', 'bookings.read_all', HomePage],
  ['/agenda', 'bookings.read_all', AgendaPage],
  ['/reservas', 'bookings.read_own', BookingsPage],
  ['/reservas/nueva', 'bookings.create', NewBookingPage],
  ['/reportes', 'reports.read', ReportsPage],
  ['/pantalla', 'display.read', DisplayPage],
  ['/admin/calendarios', 'catalog.manage', CalendarsPage],
  ['/admin/recursos', 'availability.manage', ResourcesPage],
  ['/admin/bloqueos', 'availability.manage', BlocksPage],
  ['/admin/usuarios', 'users.manage', UsersPage],
  ['/admin/roles', 'users.manage', RolesPage],
  ['/admin/seguridad', 'settings.manage', SecurityPage],
  ['/admin/actividad', 'users.manage', ActivityPage],
  ['/admin/empresa', 'settings.manage', CompanyPage],
  ['/cuenta', null, AccountPage],
]

export const preloadPage = (path: string) => MENU.find(([item]) => item === path)?.[2].preload()

/** Con la primera pantalla ya lista, baja las demás para que abran al instante. */
export function preloadAllowed(me: Me): () => void {
  const timer = setTimeout(() => {
    BookingPage.preload()
    for (const [, permission, { preload }] of MENU) {
      if (permission === null || me.permissions.includes(permission)) preload()
    }
  }, 1500)
  return () => clearTimeout(timer)
}
