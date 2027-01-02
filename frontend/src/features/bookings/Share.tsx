import { useState } from 'react'

import { texts } from '../../shared/i18n/es'
import { Button, DownloadLink, Section } from '../../shared/ui/controls'

const t = texts.share

/** Copiar la confirmación o llevarla a otro calendario; nada se envía solo (DR-32). */
export function Share({ bookingId, text }: { bookingId: string; text: string }) {
  const [result, setResult] = useState<'copied' | 'failed' | null>(null)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setResult('copied')
    } catch {
      setResult('failed')
    }
  }
  return (
    <Section title={t.title}>
      <div className="space-y-4">
        <p className="text-muted">{t.hint}</p>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => void copy()}>
            {t.copy}
          </Button>
          <DownloadLink href={`/api/v1/bookings/${bookingId}/calendar.ics`}>{t.file}</DownloadLink>
        </div>
        <p role="status">{result && t[result]}</p>
        {result === 'failed' && (
          <p className="border-line bg-bg rounded-lg border p-3 break-words whitespace-pre-line select-all">
            {text}
          </p>
        )}
      </div>
    </Section>
  )
}
