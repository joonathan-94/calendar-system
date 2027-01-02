import { useState } from 'react'

import { texts } from '../../shared/i18n/es'
import { Field } from '../../shared/ui/controls'
import type { LinkTo } from './ArticleBody'
import { searchArticles, type Article } from './articles'

export function ArticleIndex({
  id,
  articles,
  linkTo,
}: {
  id: string
  articles: Article[]
  linkTo: LinkTo
}) {
  const [query, setQuery] = useState('')
  const found = searchArticles(articles, query)
  return (
    <div className="@container space-y-4">
      <Field
        id={id}
        type="search"
        required={false}
        label={texts.help.search}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <p role="status" className="text-muted text-sm">
        {found.length > 0 ? texts.help.found(found.length) : texts.help.empty}
      </p>
      <ul className="@xl:columns-2">
        {found.map(({ slug, title }) => (
          <li key={slug} className="break-inside-avoid">
            {linkTo(slug, title)}
          </li>
        ))}
      </ul>
    </div>
  )
}
