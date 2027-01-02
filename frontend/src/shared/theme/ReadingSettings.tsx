import { texts } from '../i18n/es'
import { Choices } from './Choices'
import { READING, chooseReading, useReading, type Reading } from './reading'

const t = texts.reading

export function ReadingSettings() {
  const reading = useReading()
  const group = <K extends keyof Reading>(name: K) => (
    <Choices<Reading[K]>
      legend={t[name].label}
      showLegend
      options={(READING[name] as readonly Reading[K][]).map((value) => ({
        value,
        label: (t[name] as unknown as Record<Reading[K], string>)[value],
      }))}
      value={reading[name]}
      onChoose={(value) => chooseReading({ [name]: value })}
    />
  )
  return (
    <div className="space-y-3">
      {group('size')}
      {group('tone')}
      {group('contrast')}
      <p className="text-muted text-sm">{t.hint}</p>
    </div>
  )
}
