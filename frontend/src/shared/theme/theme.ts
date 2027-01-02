import { useSyncExternalStore } from 'react'

export const THEME_CHOICES = ['light', 'dark', 'system'] as const
export type ThemeChoice = (typeof THEME_CHOICES)[number]

// Las mismas claves y la misma lógica están en public/theme-init.js.
export const STORAGE_KEY = 'cs-theme'
export const BRAND_STORAGE_KEY = 'cs-brand'
const DARK_QUERY = '(prefers-color-scheme: dark)'

/** Lo que se guarda de la marca para aplicarla antes de pintar. */
export type StoredBrand = { theme?: ThemeChoice; light?: string; dark?: string }

const listeners = new Set<() => void>()

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Sin almacenamiento, el valor vale solo para esta visita.
  }
}

const isChoice = (value: unknown): value is ThemeChoice =>
  THEME_CHOICES.some((choice) => choice === value)

function readStoredBrand(): StoredBrand {
  try {
    return (JSON.parse(read(BRAND_STORAGE_KEY) ?? '{}') ?? {}) as StoredBrand
  } catch {
    return {}
  }
}

let chosen: ThemeChoice | null = null
let initial: ThemeChoice = 'system'

/** Lee el navegador; se llama al iniciar la aplicación. */
export function loadTheme(): void {
  const stored = read(STORAGE_KEY)
  const brandTheme = readStoredBrand().theme
  chosen = isChoice(stored) ? stored : null
  initial = isChoice(brandTheme) ? brandTheme : 'system'
}

/** La elección de la persona o, si no ha elegido, el tema inicial de la empresa. */
export function currentChoice(): ThemeChoice {
  return chosen ?? initial
}

export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, currentChoice)
}

function applyTheme(): void {
  const choice = currentChoice()
  const dark = choice === 'dark' || (choice === 'system' && window.matchMedia(DARK_QUERY).matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

export function watchSystemTheme(): () => void {
  const media = window.matchMedia(DARK_QUERY)
  media.addEventListener('change', applyTheme)
  return () => media.removeEventListener('change', applyTheme)
}

/** Guarda la elección y cambia el tema con un revelado circular desde (x, y) si es posible. */
export function chooseTheme(choice: ThemeChoice, x: number, y: number): void {
  chosen = choice
  write(STORAGE_KEY, choice)
  listeners.forEach((listener) => listener())

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced || !('startViewTransition' in document)) {
    applyTheme()
    return
  }
  const root = document.documentElement
  root.style.setProperty('--reveal-x', `${x}px`)
  root.style.setProperty('--reveal-y', `${y}px`)
  document.startViewTransition(applyTheme)
}

/** Aplica los colores y el tema inicial de la empresa, y los recuerda para la próxima carga. */
export function applyBrand(brand: Required<Pick<StoredBrand, 'theme'>> & StoredBrand): void {
  const { style } = document.documentElement
  for (const theme of ['light', 'dark'] as const) {
    const color = brand[theme]
    if (color) style.setProperty(`--brand-${theme}`, color)
    else style.removeProperty(`--brand-${theme}`)
  }
  initial = brand.theme
  write(BRAND_STORAGE_KEY, JSON.stringify(brand))
  applyTheme()
  listeners.forEach((listener) => listener())
}
