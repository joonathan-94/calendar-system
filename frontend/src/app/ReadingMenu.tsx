import { texts } from '../shared/i18n/es'
import { ReadingSettings } from '../shared/theme/ReadingSettings'
import { Icon } from '../shared/ui/Icon'
import { usePopover } from '../shared/ui/popover'

/** El botón de tamaño de letra, colores y contraste. */
export function ReadingMenu({
  placement,
  className,
  showLabel = false,
}: {
  placement: string
  className: string
  showLabel?: boolean
}) {
  const { open, setOpen, root, button } = usePopover()
  return (
    // En el teléfono el panel se ubica respecto de la cabecera, para no salirse por un lado.
    <div ref={root} className="sm:relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        title={showLabel ? undefined : texts.reading.title}
        onClick={() => setOpen(!open)}
        className={className}
      >
        <Icon name="text" />
        <span className={showLabel ? 'fade-in truncate' : 'sr-only'}>{texts.reading.title}</span>
      </button>
      {open && (
        <div
          role="group"
          aria-label={texts.reading.title}
          className={`pop bg-raised border-line shadow-pop text-text absolute z-40 max-h-[75dvh] w-80 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-2xl border p-4 text-left ${placement}`}
        >
          <ReadingSettings />
        </div>
      )}
    </div>
  )
}
