import type { Role } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'

/** Los roles propios traen su nombre; los del sistema se traducen aquí. */
export const roleName = (user: { role: Role; role_name: string | null }) =>
  user.role_name ?? texts.roles[user.role]
