import type { ReactNode } from 'react'

export function ItemList<T extends { id: string }>({
  items,
  empty,
  render,
}: {
  items: T[]
  empty: string
  render: (item: T) => ReactNode
}) {
  if (items.length === 0) return <p>{empty}</p>
  return (
    <ul>
      {items.map((item) => (
        <li
          key={item.id}
          className="border-line flex flex-wrap items-center justify-between gap-3 border-t py-3"
        >
          {render(item)}
        </li>
      ))}
    </ul>
  )
}
