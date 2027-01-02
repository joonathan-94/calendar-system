import type { ComponentProps } from 'react'

import { Select } from './controls'

/** Por región y solo con la ciudad: así basta escribir «Santiago» para encontrarla. */
export function TimezoneSelect({
  current,
  inherited,
  ...props
}: Omit<ComponentProps<typeof Select>, 'children'> & {
  /** La guardada, aunque este navegador no la conozca. */
  current: string | null | undefined
  /** Texto de la opción que usa la zona de la empresa. */
  inherited?: string
}) {
  const zones = [...new Set([...(current ? [current] : []), ...Intl.supportedValuesOf('timeZone')])]
  const regions = new Map<string, string[]>()
  for (const zone of zones.toSorted()) {
    const region = zone.split('/')[0]!
    regions.set(region, [...(regions.get(region) ?? []), zone])
  }
  return (
    <Select {...props} defaultValue={current ?? ''}>
      {inherited && <option value="">{inherited}</option>}
      {[...regions].map(([region, items]) => (
        <optgroup key={region} label={region}>
          {items.map((zone) => (
            <option key={zone} value={zone}>
              {zone.slice(zone.indexOf('/') + 1).replaceAll('_', ' ')}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  )
}
