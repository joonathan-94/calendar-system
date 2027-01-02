import { useQuery } from '@tanstack/react-query'

import { texts } from '../../shared/i18n/es'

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
  const style = {
    loading: { icon: '…', color: 'text-muted' },
    ready: { icon: '✓', color: 'text-ok' },
    error: { icon: '!', color: 'text-danger' },
  }[state]

  return (
    <section className="border-line bg-surface rounded-xl border p-6 shadow-sm">
      <h1 className="text-xl font-semibold">{texts.status.title}</h1>
      <p role="status" className="mt-4 flex items-start gap-3">
        <span aria-hidden="true" className={`font-bold ${style.color}`}>
          {style.icon}
        </span>
        <span>{texts.status[state]}</span>
      </p>
      {state === 'error' && (
        <button
          type="button"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
          className="bg-accent text-on-accent focus-visible:outline-accent mt-4 min-h-11 rounded-lg px-4 font-medium focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {query.isFetching ? texts.status.checking : texts.status.retry}
        </button>
      )}
    </section>
  )
}
