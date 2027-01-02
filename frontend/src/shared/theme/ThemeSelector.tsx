import { texts } from '../i18n/es'
import { Choices } from './Choices'
import { THEME_CHOICES, chooseTheme, useThemeChoice, type ThemeChoice } from './theme'

/** `compact` deja solo los iconos; el nombre se sigue leyendo y aparece al pasar el cursor. */
export function ThemeSelector({ compact = false }: { compact?: boolean }) {
  const choice = useThemeChoice()

  function select(next: ThemeChoice, control: HTMLElement) {
    const box = control.parentElement!.getBoundingClientRect()
    chooseTheme(next, box.left + box.width / 2, box.top + box.height / 2)
  }

  return (
    <Choices
      legend={texts.theme.label}
      compact={compact}
      options={THEME_CHOICES.map((value) => ({ value, label: texts.theme[value], icon: value }))}
      value={choice}
      onChoose={select}
    />
  )
}
