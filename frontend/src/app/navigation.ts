import type { Me } from '../shared/api/client'
import { texts } from '../shared/i18n/es'
import type { IconName } from '../shared/ui/Icon'

type Permission = Me['permissions'][number]
type Item = { to: string; label: string; icon: IconName; permission: Permission }

const t = texts.nav
const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: t.groups.work,
    items: [
      { to: '/inicio', label: t.home, icon: 'home', permission: 'bookings.read_all' },
      { to: '/agenda', label: t.agenda, icon: 'agenda', permission: 'bookings.read_all' },
      { to: '/reservas', label: t.bookings, icon: 'list', permission: 'bookings.read_own' },
      { to: '/reportes', label: t.reports, icon: 'chart', permission: 'reports.read' },
      { to: '/pantalla', label: t.display, icon: 'screen', permission: 'display.read' },
    ],
  },
  {
    title: t.groups.setup,
    items: [
      {
        to: '/admin/calendarios',
        label: t.calendars,
        icon: 'layers',
        permission: 'catalog.manage',
      },
      {
        to: '/admin/recursos',
        label: t.resources,
        icon: 'resource',
        permission: 'availability.manage',
      },
      { to: '/admin/bloqueos', label: t.blocks, icon: 'block', permission: 'availability.manage' },
      { to: '/admin/usuarios', label: t.users, icon: 'users', permission: 'users.manage' },
      { to: '/admin/roles', label: t.roles, icon: 'key', permission: 'users.manage' },
      { to: '/admin/empresa', label: t.company, icon: 'company', permission: 'settings.manage' },
      {
        to: '/admin/seguridad',
        label: t.security,
        icon: 'shield',
        permission: 'settings.manage',
      },
      { to: '/admin/actividad', label: t.activity, icon: 'clock', permission: 'users.manage' },
    ],
  },
]

/** Lo que la persona puede abrir; los grupos vacíos no aparecen. */
export function menuFor(me: Me) {
  if (me.user.must_change_password) return []
  return GROUPS.map(({ title, items }) => ({
    title,
    items: items.filter(({ permission }) => me.permissions.includes(permission)),
  })).filter(({ items }) => items.length > 0)
}

/** La primera pantalla según lo que puede hacer. */
export function homeFor({ permissions }: Me): string {
  if (permissions.includes('bookings.read_all')) return '/inicio'
  if (permissions.includes('bookings.read_own')) return '/reservas'
  return permissions.includes('display.read') ? '/pantalla' : '/cuenta'
}
