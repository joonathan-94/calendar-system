import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { matchPath } from 'react-router'

import type { Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Button } from '../../shared/ui/controls'
import { ArticleBody, type LinkTo } from './ArticleBody'
import { ArticleIndex } from './ArticleIndex'
import { readableArticles } from './articles'

// Mismo ancho que el punto de corte `lg` de Tailwind.
const WIDE = '(min-width: 64rem)'
const LINK =
  'text-accent focus-visible:outline-accent inline-flex min-h-11 items-center text-left underline focus-visible:outline-2'

function useWideScreen(): boolean {
  return useSyncExternalStore(
    (listener) => {
      const media = window.matchMedia(WIDE)
      media.addEventListener('change', listener)
      return () => media.removeEventListener('change', listener)
    },
    () => window.matchMedia(WIDE).matches,
  )
}

/**
 * Ayuda de la pantalla actual. En pantallas anchas es un panel al costado que deja
 * seguir usando la página; en las demás la cubre, sin perder lo escrito.
 */
export function HelpPanel({
  me,
  screen,
  onClose,
}: {
  me: Me | null
  screen: string
  onClose: () => void
}) {
  const readable = readableArticles(me)
  const [slug, setSlug] = useState(
    () =>
      // Una dirección exacta manda sobre un patrón: `/reservas/afectadas` y `/reservas/:id`.
      (
        readable.find(({ screens }) => screens.includes(screen)) ??
        readable.find(({ screens }) => screens.some((pattern) => matchPath(pattern, screen)))
      )?.slug,
  )
  const article = readable.find((candidate) => candidate.slug === slug)
  const wide = useWideScreen()
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    const element = dialog.current!
    if (wide) element.show()
    else element.showModal()
    return () => element.close()
  }, [wide])
  useEffect(() => title.current?.focus(), [wide, slug])

  const linkTo: LinkTo = (target, label) =>
    readable.some((candidate) => candidate.slug === target) ? (
      <button type="button" onClick={() => setSlug(target)} className={LINK}>
        {label}
      </button>
    ) : (
      label
    )

  return (
    <dialog
      ref={dialog}
      aria-labelledby="help-title"
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
      // Cierre del navegador, como el gesto de volver; no el cambio entre panel y modal.
      onClose={() => !dialog.current?.open && onClose()}
      className={`bg-surface text-text border-line overflow-y-auto p-4 print:hidden ${
        wide
          ? 'sticky top-0 m-0 h-dvh w-96 shrink-0 border-l'
          : 'm-0 h-dvh max-h-none w-screen max-w-none'
      }`}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2
          id="help-title"
          ref={title}
          tabIndex={-1}
          className="min-w-0 py-2 text-lg font-semibold break-words outline-none"
        >
          {article?.title ?? texts.help.title}
        </h2>
        <Button variant="secondary" onClick={onClose}>
          {texts.help.close}
        </Button>
      </div>
      {article ? (
        <>
          <ArticleBody article={article} heading="h3" linkTo={linkTo} />
          <div className="mt-6">
            <Button variant="secondary" onClick={() => setSlug(undefined)}>
              {texts.help.index}
            </Button>
          </div>
        </>
      ) : (
        <ArticleIndex id="help-panel-search" articles={readable} linkTo={linkTo} />
      )}
      <p className="mt-4">
        <a href="/ayuda" target="_blank" rel="noopener" className={LINK}>
          {texts.help.manual}
        </a>
      </p>
      {me && <p className="text-muted mt-2 text-sm">{texts.help.version(me.version)}</p>}
    </dialog>
  )
}
