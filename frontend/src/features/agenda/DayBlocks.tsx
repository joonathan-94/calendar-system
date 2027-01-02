import type { Agenda } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { resourceLabel } from '../catalog/catalog'
import { toTime } from '../catalog/schedule'
import { blocksOn } from './agenda'

/** Lo bloqueado ese día, antes de sus reservas. */
export function DayBlocks({ agenda, day }: { agenda: Agenda; day: string }) {
  return blocksOn(agenda.blocks, day).map((block) => {
    const resource = agenda.resources.find(({ id }) => id === block.resource_id)
    const hours =
      block.start_minute !== null && block.end_minute !== null
        ? `${toTime(block.start_minute)} – ${toTime(block.end_minute)}`
        : texts.blocks.allDay
    return (
      <p
        key={block.id}
        className="border-control text-muted bg-bg rounded-lg border border-dashed px-2.5 py-1.5 text-sm break-words"
      >
        {texts.agenda.blocked(block.reason)}
        <br />
        {[hours, resource ? resourceLabel(resource) : texts.blocks.company].join(' · ')}
      </p>
    )
  })
}
