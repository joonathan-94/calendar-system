import { Link, useParams } from 'react-router'

import type { Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { Button, ButtonLink } from '../../shared/ui/controls'
import { Page } from '../../shared/ui/layout'
import { ArticleBody, type LinkTo } from './ArticleBody'
import { ArticleIndex } from './ArticleIndex'
import { readableArticles } from './articles'

export function HelpPage({ me }: { me: Me | null }) {
  const { slug } = useParams()
  const readable = readableArticles(me)
  const article = readable.find((candidate) => candidate.slug === slug)

  const linkTo: LinkTo = (target, label) =>
    readable.some((candidate) => candidate.slug === target) ? (
      <Link
        to={`/ayuda/${target}`}
        className="text-accent focus-visible:outline-accent inline-flex min-h-11 items-center rounded font-medium underline underline-offset-4 focus-visible:outline-2"
      >
        {label}
      </Link>
    ) : (
      label
    )
  const footer = me && <p className="text-muted mt-6 text-sm">{texts.help.version(me.version)}</p>

  if (article) {
    return (
      <Page key={article.slug} title={article.title} focusTitle>
        <ArticleBody article={article} heading="h2" linkTo={linkTo} />
        <div className="mt-6 flex flex-wrap items-center gap-4 print:hidden">
          <ButtonLink variant="secondary" icon="left" to="/ayuda">
            {texts.help.index}
          </ButtonLink>
          <Button variant="secondary" icon="print" onClick={() => window.print()}>
            {texts.help.printArticle}
          </Button>
        </div>
        {footer}
      </Page>
    )
  }
  return (
    <Page title={texts.help.title} intro={texts.help.intro}>
      <div className="print:hidden">
        <ArticleIndex id="help-search" articles={readable} linkTo={linkTo} />
        <div className="mt-6">
          <Button variant="secondary" icon="print" onClick={() => window.print()}>
            {texts.help.print}
          </Button>
        </div>
      </div>
      {/* El manual completo solo aparece en papel o al guardar como PDF. */}
      <div className="hidden space-y-8 print:block">
        {readable.map((item) => (
          <article key={item.slug}>
            <h2 className="mb-3 text-lg font-semibold">{item.title}</h2>
            <ArticleBody article={item} heading="h3" linkTo={(_, label) => label} />
          </article>
        ))}
      </div>
      {footer}
    </Page>
  )
}
