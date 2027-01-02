import { useState } from 'react'
import { useNavigate } from 'react-router'

import { texts } from '../../shared/i18n/es'
import { Button, Card, QueryStatus } from '../../shared/ui/controls'
import { BookingList } from './BookingList'
import { useAffected } from './bookings'

const t = texts.affected

/** Reservas confirmadas que ya no caben en el horario o cayeron en un bloqueo (DR-36). */
export function AffectedPage() {
  const navigate = useNavigate()
  const [offset, setOffset] = useState(0)
  const affected = useAffected(offset)
  return (
    <Card title={t.title}>
      <div className="space-y-4">
        <p className="text-muted">{t.intro}</p>
        <QueryStatus query={affected} />
        {affected.data && (
          <BookingList page={affected.data} empty={t.empty} offset={offset} onOffset={setOffset} />
        )}
        <Button variant="secondary" onClick={() => void navigate('/reservas')}>
          {texts.bookings.toList}
        </Button>
      </div>
    </Card>
  )
}
