import { useEffect, useState } from 'react'

import { texts } from '../i18n/es'
import { Actions, Button } from './controls'

/** «Volver» en un editor largo: si hay cambios sin guardar, pregunta antes de perderlos. */
export function LeaveButton({ dirty, onLeave }: { dirty: boolean; onLeave: () => void }) {
  const [asking, setAsking] = useState(false)
  useEffect(() => {
    if (!dirty) return
    // Al recargar o cerrar la pestaña, el navegador muestra su propio aviso.
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  if (asking && dirty) {
    return (
      <div className="fade-in w-full space-y-3">
        <p role="alert" className="text-warn font-medium">
          {texts.common.unsaved}
        </p>
        <Actions>
          <Button variant="danger" onClick={onLeave}>
            {texts.common.discard}
          </Button>
          <Button autoFocus variant="secondary" onClick={() => setAsking(false)}>
            {texts.common.keepEditing}
          </Button>
        </Actions>
      </div>
    )
  }
  return (
    <Button variant="secondary" onClick={() => (dirty ? setAsking(true) : onLeave())}>
      {texts.common.back}
    </Button>
  )
}
