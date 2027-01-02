import { useEffect, useState } from 'react'

import { texts } from '../i18n/es'
import {
  THEME_CHOICES,
  applyThemeWithTransition,
  applyTheme,
  readChoice,
  saveChoice,
  watchSystemTheme,
  type ThemeChoice,
} from './theme'

export function ThemeSelector() {
  const [choice, setChoice] = useState<ThemeChoice>(readChoice)

  useEffect(() => {
    if (choice !== 'system') return
    return watchSystemTheme(() => applyTheme('system'))
  }, [choice])

  function select(next: ThemeChoice, control: HTMLElement) {
    const box = control.parentElement!.getBoundingClientRect()
    setChoice(next)
    saveChoice(next)
    applyThemeWithTransition(next, box.left + box.width / 2, box.top + box.height / 2)
  }

  return (
    <fieldset className="border-line bg-surface flex rounded-lg border p-1">
      <legend className="sr-only">{texts.theme.label}</legend>
      {THEME_CHOICES.map((option) => (
        <label
          key={option}
          className="has-checked:bg-accent has-checked:text-on-accent has-focus-visible:outline-accent flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md px-3 text-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
        >
          <input
            type="radio"
            name="theme"
            className="sr-only"
            checked={choice === option}
            onChange={(event) => select(option, event.currentTarget)}
          />
          {texts.theme[option]}
        </label>
      ))}
    </fieldset>
  )
}
