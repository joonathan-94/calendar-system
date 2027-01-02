import { useId } from 'react'

import { Icon, type IconName } from '../ui/Icon'

/** Opciones unidas, de una sola elección. `compact` deja solo los iconos. */
export function Choices<T extends string>({
  legend,
  showLegend = false,
  options,
  value,
  onChoose,
  compact = false,
}: {
  legend: string
  showLegend?: boolean
  options: { value: T; label: string; icon?: IconName }[]
  value: T
  onChoose: (value: T, control: HTMLElement) => void
  compact?: boolean
}) {
  const name = useId()
  return (
    <fieldset>
      <legend className={showLegend ? 'text-muted mb-1.5 text-sm font-medium' : 'sr-only'}>
        {legend}
      </legend>
      <div className="bg-hover flex flex-wrap rounded-[11px] p-0.5">
        {options.map((option) => (
          <label
            key={option.value}
            title={compact ? option.label : undefined}
            className={`text-muted hover:text-text has-checked:bg-selected has-checked:text-text has-checked:shadow-card has-focus-visible:outline-accent flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-sm font-semibold has-focus-visible:outline-2 pointer-fine:min-h-9 ${compact ? 'min-w-10 px-2' : 'px-2.5'}`}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === option.value}
              onChange={(event) => onChoose(option.value, event.currentTarget)}
            />
            {option.icon && <Icon name={option.icon} className="size-4" />}
            <span className={compact ? 'sr-only' : ''}>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
