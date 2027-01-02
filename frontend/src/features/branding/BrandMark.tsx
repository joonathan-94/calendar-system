import { texts } from '../../shared/i18n/es'
import { useBranding } from './branding'

/** El icono de la empresa o, si no tiene, su inicial sobre el color de la marca. */
export function BrandMark({
  company,
  className = 'size-9',
}: {
  company?: string
  className?: string
}) {
  const branding = useBranding()
  const name = company ?? branding?.name ?? texts.appName
  if (branding?.icon_url) {
    return <img src={branding.icon_url} alt="" className={`shrink-0 rounded-[10px] ${className}`} />
  }
  return (
    <span
      aria-hidden="true"
      className={`bg-accent text-on-accent flex shrink-0 items-center justify-center rounded-[10px] text-lg font-extrabold uppercase ${className}`}
    >
      {name.charAt(0)}
    </span>
  )
}
