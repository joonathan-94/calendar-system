import { texts } from '../i18n/es'
import { Button } from './controls'

/** Avanza por una lista larga; nada si cabe en una página. */
export function Pager({
  offset,
  size,
  total,
  onOffset,
}: {
  offset: number
  size: number
  total: number
  onOffset: (offset: number) => void
}) {
  if (total <= size && offset === 0) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-muted text-sm">
        {texts.users.range(offset + 1, Math.min(offset + size, total), total)}
      </span>
      <div className="flex gap-2">
        <Button
          variant="secondary"
          icon="left"
          disabled={offset === 0}
          onClick={() => onOffset(offset - size)}
        >
          {texts.users.previous}
        </Button>
        <Button
          variant="secondary"
          disabled={offset + size >= total}
          onClick={() => onOffset(offset + size)}
        >
          {texts.users.next}
        </Button>
      </div>
    </div>
  )
}
