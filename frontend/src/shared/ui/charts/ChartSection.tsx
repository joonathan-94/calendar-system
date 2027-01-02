import { useState, type ReactNode } from 'react'

import { texts } from '../../i18n/es'
import { IconButton } from '../controls'
import { Section } from '../layout'

export type Table = { columns: string[]; rows: (string | number)[][] }

/** Los mismos datos de un gráfico, en filas: para leerlos uno a uno o sin verlos. */
export function DataTable({ caption, columns, rows }: Table & { caption: string }) {
  return (
    // Se recorre también con el teclado cuando no cabe completa.
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className="focus-visible:outline-accent relative max-h-96 overflow-auto rounded-lg focus-visible:outline-2 print:max-h-none print:overflow-visible"
    >
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column, index) => (
              <th
                key={column}
                scope="col"
                className={`bg-surface border-line text-muted sticky top-0 border-b px-2 py-2 font-semibold whitespace-nowrap ${index === 0 ? 'text-left' : 'text-right'}`}
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, position) => (
            <tr key={position} className="border-line border-b last:border-0">
              {row.map((cell, index) =>
                index === 0 ? (
                  <th key={index} scope="row" className="px-2 py-2 text-left font-medium">
                    {cell}
                  </th>
                ) : (
                  <td key={index} className="px-2 py-2 text-right tabular-nums">
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Un gráfico que también se puede ver como tabla. */
export function ChartSection({
  title,
  hint,
  table,
  className = '',
  children,
}: {
  title: string
  hint?: string
  table: Table
  className?: string
  children: ReactNode
}) {
  const [asTable, setAsTable] = useState(false)
  return (
    <Section
      title={title}
      hint={hint}
      className={`break-inside-avoid ${className}`}
      actions={
        <IconButton
          icon={asTable ? 'chart' : 'table'}
          label={asTable ? texts.charts.asChart(title) : texts.charts.asTable(title)}
          onClick={() => setAsTable(!asTable)}
        />
      }
    >
      {asTable ? <DataTable caption={title} {...table} /> : children}
    </Section>
  )
}
