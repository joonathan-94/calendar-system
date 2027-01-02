const CIRCLE = 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Z'

/** Trazos propios sobre una cuadrícula de 24: sin librería ni peticiones. */
const PATHS = {
  home: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5.5h4V20',
  agenda: 'M4 6h16v14H4ZM4 10.5h16M8.5 3.5V8M15.5 3.5V8M8 14h3.5M8 17h3.5M15 14h1',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  chart: 'M4 4v16h16M8.5 16v-3.5M12.5 16V8M16.5 16v-6',
  screen: 'M3.5 5h17v11h-17ZM8.5 20h7M12 16v4',
  layers: 'M12 4L3.5 8.5 12 13l8.5-4.5ZM3.5 12.5L12 17l8.5-4.5M3.5 16.5L12 21l8.5-4.5',
  resource: 'M12 3.5L20 8v8l-8 4.5L4 16V8ZM4 8l8 4.5L20 8M12 12.5v8',
  block: `${CIRCLE}M6 6l12 12`,
  users:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M17.5 14.9c2.1.7 3.5 2.6 3.5 5.1',
  company: 'M5 20V5.5L13 3v17M13 9h6v11M3 20h18M8 8.5h2M8 12h2M8 15.5h2M16 13h.01M16 16.5h.01',
  help: `${CIRCLE}M9.5 9.7a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 16.7h.01`,
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5c0-3.8 3.4-6 7.5-6s7.5 2.2 7.5 6',
  key: 'M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM11 12l8.5-8.5M15.5 7.5l3 3M18 5l2 2',
  logout: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9.5',
  light:
    'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3L7 7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7',
  dark: 'M20 14.2A8.3 8.3 0 0 1 9.8 4 8.3 8.3 0 1 0 20 14.2Z',
  system: 'M3.5 5h17v11h-17ZM8.5 20h7M12 16v4',
  text: 'M2.5 18L8 5.5 13.5 18M4.4 14h7.2M14.5 18l3.5-8 3.5 8M15.7 15.5h4.6',
  menu: 'M4 7h16M4 12h16M4 17h16',
  collapse: 'M4 5h16v14H4ZM9.5 5v14M16 9.5L13.5 12l2.5 2.5',
  expand: 'M4 5h16v14H4ZM9.5 5v14M13.5 9.5L16 12l-2.5 2.5',
  left: 'M14.5 6l-6 6 6 6',
  right: 'M9.5 6l6 6-6 6',
  down: 'M6 9.5l6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.3 15.3L20 20',
  download: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M4.5 20h15',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7Z',
  show: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  hide: 'M4 4l16 16M9.5 5.8A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.8 3.5M6.2 7.6A15.6 15.6 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4-.9M10 10a3 3 0 0 0 4 4',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  alert: 'M12 4L2.5 20h19ZM12 10v4.5M12 17.3h.01',
  shield: 'M12 3l7.5 3v5.5c0 4.5-3 7.8-7.5 9.5-4.5-1.7-7.5-5-7.5-9.5V6ZM8.5 12l2.5 2.5 4.5-5',
  clock: `${CIRCLE}M12 7.5V12l3 2`,
  close: 'M6 6l12 12M18 6L6 18',
  table: 'M4 5h16v14H4ZM4 10h16M4 14.5h16M10 10v9',
  edit: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19ZM13.5 7l3.5 3.5',
  copy: 'M9 9h11v11H9ZM15 9V4H4v11h5',
} as const

export type IconName = keyof typeof PATHS

/** Siempre acompaña a un texto, visible o accesible: no se lee en voz alta. */
export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
