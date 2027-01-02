import { useState, type ReactNode } from 'react'

import { texts } from '../../shared/i18n/es'
import { Field } from '../../shared/ui/controls'
import { Empty } from '../../shared/ui/layout'
import type { IconName } from '../../shared/ui/Icon'
import { matchesWords } from '../../shared/text'

/** Con menos, la lista se recorre de un vistazo y el buscador estorba. */
const SEARCHABLE = 8

/** Filas separadas por una línea; un solo estilo para todas las listas. */
export function ItemList<T extends { id: string }>({
  items,
  empty,
  icon,
  action,
  textOf,
  render,
  cards = false,
}: {
  items: T[]
  empty: string
  icon: IconName
  /** Cómo agregar el primero. */
  action?: ReactNode
  /** Con qué texto se encuentra; sin esto no hay buscador. */
  textOf?: (item: T) => string
  render: (item: T) => ReactNode
  /** En tarjetas, cuando cada elemento tiene varios datos que comparar. */
  cards?: boolean
}) {
  const [query, setQuery] = useState('')
  if (items.length === 0) {
    return (
      <Empty icon={icon} action={action}>
        {empty}
      </Empty>
    )
  }
  const searchable = textOf !== undefined && items.length > SEARCHABLE
  const shown = searchable ? items.filter((item) => matchesWords(textOf(item), query)) : items
  return (
    <div>
      {searchable && (
        <div className="mb-3 max-w-sm">
          <Field
            id="filter"
            type="search"
            quiet
            required={false}
            label={texts.common.filter}
            placeholder={texts.common.filter}
            autoComplete="off"
            value={query}
            onChange={({ target }) => setQuery(target.value)}
          />
        </div>
      )}
      <ul
        className={
          cards
            ? 'stagger grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(17rem,1fr))]'
            : 'divide-line divide-y'
        }
      >
        {shown.map((item) => (
          <li
            key={item.id}
            className={
              cards
                ? 'border-line hover:border-edge hover:shadow-pop flex flex-col gap-4 rounded-xl border p-4 transition-[border-color,box-shadow]'
                : 'flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-3.5 first:pt-0 last:pb-0'
            }
          >
            {render(item)}
          </li>
        ))}
      </ul>
      <p role="status" className="text-muted">
        {searchable && shown.length === 0 && texts.common.noMatch}
      </p>
    </div>
  )
}
