import { Link } from 'react-router'

import type { Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Icon } from '../../shared/ui/Icon'
import { Section } from '../../shared/ui/layout'
import { useCalendars, useResources } from '../catalog/catalog'

const t = texts.home.steps

/** Qué falta para recibir la primera reserva. Desaparece cuando está todo listo. */
export function FirstSteps({ me, hasBookings }: { me: Me; hasBookings: boolean }) {
  const calendars = useCalendars()
  const resources = useResources()
  if (!me.permissions.includes('catalog.manage') || !calendars.data || !resources.data) return null
  const steps = [
    {
      ...t.resource,
      to: '/admin/recursos',
      done: resources.data.some(({ has_schedule }) => has_schedule),
    },
    {
      ...t.calendar,
      to: '/admin/calendarios',
      done: calendars.data.some(({ resource_ids }) => resource_ids.length > 0),
    },
    { ...t.booking, to: '/reservas/nueva', done: hasBookings },
  ]
  // Con el sistema ya armado, un día sin reservas no es un paso pendiente.
  if (steps[0]!.done && steps[1]!.done) return null
  return (
    <Section title={t.title} hint={t.hint}>
      <ol className="grid gap-3 md:grid-cols-3">
        {steps.map(({ title, hint, to, done }, index) => (
          <li
            key={to}
            className="border-line hover:border-accent relative flex gap-3 rounded-xl border p-4"
          >
            <span
              aria-hidden="true"
              className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full font-bold ${done ? 'bg-accent text-on-accent' : 'bg-accent-soft text-accent'}`}
            >
              {done ? <Icon name="check" className="size-4" /> : index + 1}
            </span>
            <div className="min-w-0">
              <Link
                to={to}
                className="focus-visible:after:outline-accent font-semibold outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2"
              >
                {title}
                {done && <span className="sr-only"> ({t.done})</span>}
              </Link>
              <p className="text-muted text-sm">{hint}</p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  )
}
