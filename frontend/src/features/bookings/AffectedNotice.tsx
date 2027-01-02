import { Link } from 'react-router'

import { texts } from '../../shared/i18n/es'

/** Aviso tras un cambio que dejó reservas sin atención. No se cancelan solas (DR-36). */
export function AffectedNotice({ message }: { message: string | false }) {
  // La región existe siempre: así el aviso se anuncia al aparecer.
  return (
    <div role="status">
      {message && (
        <div className="border-control rounded-lg border p-3">
          <p>
            <span aria-hidden="true" className="font-bold" style={{ color: 'var(--cal-amber)' }}>
              !{' '}
            </span>
            {message}
          </p>
          <Link
            to="/reservas/afectadas"
            className="text-accent focus-visible:outline-accent inline-flex min-h-11 items-center font-medium underline focus-visible:outline-2"
          >
            {texts.affected.review}
          </Link>
        </div>
      )}
    </div>
  )
}
