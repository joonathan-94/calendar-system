import { useId } from 'react'

import { texts } from '../i18n/es'
import { Icon } from '../ui/Icon'
import { THEME_CHOICES, chooseTheme, useThemeChoice, type ThemeChoice } from './theme'

/** `compact` deja solo los iconos; el nombre se sigue leyendo y aparece al pasar el cursor. */
export function ThemeSelector({ compact = false }: { compact?: boolean }) {
  const choice = useThemeChoice()
  const name = useId()

  function select(next: ThemeChoice, control: HTMLElement) {
    const box = control.parentElement!.getBoundingClientRect()
    chooseTheme(next, box.left + box.width / 2, box.top + box.height / 2)
  }

  return (
    <fieldset className="bg-hover flex rounded-[11px] p-0.5">
      <legend className="sr-only">{texts.theme.label}</legend>
      {THEME_CHOICES.map((option) => (
        <label
          key={option}
          title={compact ? texts.theme[option] : undefined}
          className={`text-muted hover:text-text has-checked:bg-selected has-checked:text-text has-checked:shadow-card has-focus-visible:outline-accent flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-sm font-semibold has-focus-visible:outline-2 pointer-fine:min-h-9 ${compact ? 'min-w-10 px-2' : 'px-2.5'}`}
        >
          <input
            type="radio"
            name={name}
            className="sr-only"
            checked={choice === option}
            onChange={(event) => select(option, event.currentTarget)}
          />
          <Icon name={option} className="size-4" />
          <span className={compact ? 'sr-only' : ''}>{texts.theme[option]}</span>
        </label>
      ))}
    </fieldset>
  )
}
