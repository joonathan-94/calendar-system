import { Link } from 'react-router'

import { texts } from '../../shared/i18n/es'
import { Icon } from '../../shared/ui/Icon'

/** Aviso tras un cambio que dejó reservas sin atención. No se cancelan solas (DR-36). */
export function AffectedNotice({ message }: { message: string | false }) {
  // La región existe siempre: así el aviso se anuncia al aparecer. Vacía no ocupa lugar.
  return (
    <div role="status" className="empty:absolute">
      {message && (
        <div className="fade-in bg-warn-soft flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl px-4 py-2">
          <p className="flex min-w-0 flex-1 basis-60 items-center gap-2.5 font-medium">
            <Icon name="alert" className="text-warn size-5" />
            <span className="min-w-0">{message}</span>
          </p>
          <Link
            to="/reservas/afectadas"
            className="focus-visible:outline-accent inline-flex min-h-11 items-center rounded font-semibold underline underline-offset-4 focus-visible:outline-2"
          >
            {texts.affected.review}
          </Link>
        </div>
      )}
    </div>
  )
}
