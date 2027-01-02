import { formatRate } from '../../format'

/** Una proporción sobre su total, con el valor siempre escrito al lado. */
export function Meter({ value, label }: { value: number | null; label?: string }) {
  return (
    <div className="flex items-center gap-3">
      <div
        aria-hidden="true"
        className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,var(--surface))] print:[print-color-adjust:exact]"
      >
        {value !== null && value > 0 && (
          <div
            className="grow-right bg-accent h-full rounded-full print:[print-color-adjust:exact]"
            style={{ width: `${Math.min(100, value * 100)}%` }}
          />
        )}
      </div>
      <span className="w-12 shrink-0 text-right font-semibold tabular-nums">
        {label ?? formatRate(value)}
      </span>
    </div>
  )
}
