import { useQuery } from '@tanstack/react-query'

import { texts } from '../../shared/i18n/es'
import { Button } from '../../shared/ui/controls'
import { Icon } from '../../shared/ui/Icon'
import { Page } from '../../shared/ui/layout'

async function fetchReady(): Promise<true> {
  const response = await fetch('/health/ready', { signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const body: unknown = await response.json()
  if ((body as { status?: unknown }).status !== 'ok') throw new Error('unexpected response')
  return true
}

export function StatusPage() {
  const query = useQuery({ queryKey: ['health', 'ready'], queryFn: fetchReady, retry: false })
  const state = query.isSuccess ? 'ready' : query.isError ? 'error' : 'loading'
  const look = {
    loading: { icon: 'clock', color: 'text-muted' },
    ready: { icon: 'check', color: 'text-ok' },
    error: { icon: 'alert', color: 'text-danger' },
  } as const

  return (
    <Page title={texts.status.title}>
      <p role="status" className="flex items-center gap-3 font-medium">
        <span className={look[state].color}>
          <Icon name={look[state].icon} className="size-6" />
        </span>
        <span>{texts.status[state]}</span>
      </p>
      {state === 'error' && (
        <div className="mt-4">
          <Button onClick={() => void query.refetch()} aria-disabled={query.isFetching}>
            {query.isFetching ? texts.status.checking : texts.retry}
          </Button>
        </div>
      )}
    </Page>
  )
}
