import { useEffect, useSyncExternalStore } from 'react'

import { Icon } from './Icon'

const VISIBLE_TIME = 5000

let current: { id: number; message: string } | null = null
const listeners = new Set<() => void>()

function show(next: typeof current) {
  current = next
  listeners.forEach((listener) => listener())
}

/** Confirma algo cuando la pantalla que lo hizo ya se cerró. */
export function notify(message: string) {
  show({ id: (current?.id ?? 0) + 1, message })
}

export function Toaster() {
  const toast = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => current,
  )
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => show(null), VISIBLE_TIME)
    return () => clearTimeout(timer)
  }, [toast])
  return (
    // La región existe siempre: así el aviso se anuncia al aparecer.
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center print:hidden"
    >
      {toast && (
        <p
          key={toast.id}
          className="enter bg-text text-bg shadow-pop flex items-center gap-2 rounded-xl px-4 py-3 font-semibold"
        >
          <Icon name="check" />
          {toast.message}
        </p>
      )}
    </div>
  )
}
