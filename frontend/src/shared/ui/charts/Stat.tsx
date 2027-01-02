import type { ReactNode } from 'react'

/** Una cifra que se lee de lejos, con su contexto debajo. */
export function Stat({
  label,
  value,
  children,
}: {
  label: string
  value: string
  children?: ReactNode
}) {
  return (
    <div className="border-line bg-surface shadow-card min-w-0 rounded-2xl border p-4">
      <dt className="text-muted text-sm font-medium">{label}</dt>
      <dd className="mt-1">
        <span className="block text-3xl leading-tight font-bold tracking-tight">{value}</span>
        {children && <div className="text-muted mt-1 text-sm">{children}</div>}
      </dd>
    </div>
  )
}
