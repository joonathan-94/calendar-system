import type { CSSProperties } from 'react'

import { texts } from '../../shared/i18n/es'
import { accentFor } from '../../shared/theme/color'

const t = texts.branding.preview

export type Preview = {
  name: string
  color: string | null
  message: string
  logoLight: string | null
  logoDark: string | null
}

/** Cómo se verá la marca en ambos temas a la vez, sin aplicarla todavía. */
export function BrandPreview({ name, color, message, logoLight, logoDark }: Preview) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {(['light', 'dark'] as const).map((theme) => {
        const logo = theme === 'light' ? (logoLight ?? logoDark) : (logoDark ?? logoLight)
        const accent = color ? accentFor(theme, color) : 'initial'
        const style = { '--brand-light': accent, '--brand-dark': accent } as CSSProperties
        return (
          <figure key={theme} data-theme={theme} style={style} className="text-text min-w-0">
            <figcaption className="bg-surface border-line rounded-t-xl border px-3 py-2 text-sm font-medium">
              {texts.theme[theme]}
            </figcaption>
            <div className="bg-bg border-line space-y-3 rounded-b-xl border border-t-0 p-3">
              <div className="bg-surface border-line flex min-h-14 items-center rounded-lg border px-3">
                {logo ? (
                  <img src={logo} alt={name} className="h-8 max-w-32 object-contain object-left" />
                ) : (
                  <span className="font-semibold break-words">{name}</span>
                )}
              </div>
              <div className="bg-surface border-line rounded-lg border p-3 text-sm">
                <p className="font-medium">{texts.login.title}</p>
                {message && <p className="mt-1 break-words whitespace-pre-line">{message}</p>}
                <p className="mt-3 flex flex-wrap items-center gap-3">
                  <span className="bg-accent text-on-accent rounded-[10px] px-3 py-2 font-semibold">
                    {texts.login.submit}
                  </span>
                  <span className="text-accent underline">{t.link}</span>
                  <span className="bg-accent-soft rounded-md px-2 py-1">{t.selected}</span>
                </p>
              </div>
              <div className="bg-surface border-line border-l-accent rounded-lg border border-l-4 p-3 text-sm">
                <p className="font-medium">{t.booking}</p>
                <p className="text-muted">{t.bookingDetail}</p>
              </div>
            </div>
          </figure>
        )
      })}
    </div>
  )
}
