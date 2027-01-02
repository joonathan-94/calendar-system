import { useSyncExternalStore } from 'react'

/** Ajustes de lectura de cada persona; lo primero de cada lista es lo normal. */
export const READING = {
  size: ['normal', 'large', 'xlarge'],
  tone: ['normal', 'warm'],
  contrast: ['normal', 'high'],
} as const

export type Reading = { [K in keyof typeof READING]: (typeof READING)[K][number] }

/** Cuánto crece todo lo medido en rem; los mismos valores están en index.css. */
export const SCALE: Record<Reading['size'], number> = { normal: 1, large: 1.15, xlarge: 1.3 }

// La misma clave y los mismos atributos están en public/theme-init.js.
export const READING_KEY = 'cs-reading'

const listeners = new Set<() => void>()
let current: Reading = { size: 'normal', tone: 'normal', contrast: 'normal' }

function apply(): void {
  const { dataset } = document.documentElement
  for (const [name, value] of Object.entries(current)) dataset[name] = value
}

/** Lee el navegador; se llama al iniciar la aplicación. */
export function loadReading(): void {
  let stored: Record<string, unknown> = {}
  try {
    stored = (JSON.parse(localStorage.getItem(READING_KEY) ?? '{}') ?? {}) as typeof stored
  } catch {
    // Sin almacenamiento, o con un valor dañado, se ve como siempre.
  }
  const pick = <K extends keyof Reading>(name: K) =>
    (READING[name] as readonly unknown[]).includes(stored[name])
      ? (stored[name] as Reading[K])
      : (READING[name][0] as Reading[K])
  current = { size: pick('size'), tone: pick('tone'), contrast: pick('contrast') }
  apply()
}

export function chooseReading(change: Partial<Reading>): void {
  current = { ...current, ...change }
  try {
    localStorage.setItem(READING_KEY, JSON.stringify(current))
  } catch {
    // Sin almacenamiento, la elección vale para esta visita.
  }
  apply()
  listeners.forEach((listener) => listener())
}

export function useReading(): Reading {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => current,
  )
}
