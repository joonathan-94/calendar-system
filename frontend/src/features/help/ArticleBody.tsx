import { Fragment, type ReactNode } from 'react'

import type { Article } from './articles'

/** Crea el enlace a otro artículo; si no se puede leer, devuelve solo el texto. */
export type LinkTo = (slug: string, label: string) => ReactNode

function inline(text: string, linkTo: LinkTo): ReactNode[] {
  return text.split(/(\*\*.+?\*\*|\[.+?\]\(.+?\))/).map((part, index) => {
    const link = /^\[(.+)\]\((.+)\)$/.exec(part)
    if (link) return <Fragment key={index}>{linkTo(link[2]!, link[1]!)}</Fragment>
    if (part.startsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
    return part
  })
}

/**
 * Muestra el Markdown de los artículos: títulos `##`, listas, negrita y enlaces.
 * Todo se escribe como texto de React; no interpreta HTML.
 */
export function ArticleBody({
  article,
  heading: Heading,
  linkTo,
}: {
  article: Article
  heading: 'h2' | 'h3'
  linkTo: LinkTo
}) {
  return (
    <div className="space-y-4 break-words">
      {article.body.split(/\n{2,}/).map((block, index) => {
        if (block.startsWith('## ')) {
          return (
            <Heading key={index} className="pt-2 font-semibold">
              {block.slice(3)}
            </Heading>
          )
        }
        const marker = /^(\d+\.|-) /.exec(block)?.[1]
        if (!marker) return <p key={index}>{inline(block.replaceAll('\n', ' '), linkTo)}</p>
        const List = marker === '-' ? 'ul' : 'ol'
        return (
          <List
            key={index}
            className={`space-y-2 pl-6 ${marker === '-' ? 'list-disc' : 'list-decimal'}`}
          >
            {block
              .split(/^(?:\d+\.|-) /m)
              .filter(Boolean)
              .map((item, position) => (
                <li key={position}>{inline(item.trim().replaceAll(/\s*\n\s*/g, ' '), linkTo)}</li>
              ))}
          </List>
        )
      })}
    </div>
  )
}
