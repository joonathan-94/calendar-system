import type { Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { ButtonLink, QueryStatus } from '../../shared/ui/controls'
import { Page } from '../../shared/ui/layout'
import { usePageOffset } from '../../shared/ui/view'
import { BookingList } from './BookingList'
import { PAGE_SIZE, useAffected } from './bookings'

const t = texts.affected

/** Reservas confirmadas que ya no caben en el horario o cayeron en un bloqueo (DR-36). */
export function AffectedPage({ me }: { me: Me }) {
  const [offset, setOffset] = usePageOffset(PAGE_SIZE)
  const affected = useAffected(offset)
  return (
    <Page
      title={t.title}
      intro={t.intro}
      width="list"
      actions={
        <ButtonLink variant="secondary" icon="left" to="/reservas">
          {texts.bookings.toList}
        </ButtonLink>
      }
    >
      <QueryStatus query={affected} skeleton />
      {affected.data && (
        <BookingList
          page={affected.data}
          busy={affected.isPlaceholderData}
          empty={t.empty}
          offset={offset}
          companyTimezone={me.company.timezone}
          onOffset={setOffset}
        />
      )}
    </Page>
  )
}
