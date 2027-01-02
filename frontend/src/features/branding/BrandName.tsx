import type { Branding } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { useBranding } from './branding'

const LOGO = 'h-10 max-w-48 object-contain object-left'

/** Logo del tema activo o, sin logo, el nombre de la empresa. */
export function BrandName({ company }: { company?: string }) {
  const branding: Partial<Branding> = useBranding() ?? {}
  const name = company ?? branding.name ?? texts.appName
  const { logo_light_url: light, logo_dark_url: dark } = branding
  if (!light && !dark) return <span className="font-semibold break-words">{name}</span>
  if (!light || !dark) return <img src={(light ?? dark)!} alt={name} className={LOGO} />
  return (
    <>
      <img src={light} alt={name} className={`${LOGO} dark:hidden`} />
      <img src={dark} alt={name} className={`${LOGO} hidden dark:block`} />
    </>
  )
}
