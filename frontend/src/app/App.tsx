import { Link, Route, Routes } from 'react-router'

import { StatusPage } from '../features/status/StatusPage'
import { texts } from '../shared/i18n/es'
import { ThemeSelector } from '../shared/theme/ThemeSelector'

function NotFound() {
  return (
    <section>
      <h1 className="text-xl font-semibold">{texts.notFound.title}</h1>
      <Link to="/" className="text-accent mt-4 inline-flex min-h-11 items-center underline">
        {texts.notFound.back}
      </Link>
    </section>
  )
}

export function App() {
  return (
    <>
      <header className="border-line bg-surface border-b">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 p-4">
          <span className="font-semibold">{texts.appName}</span>
          <ThemeSelector />
        </div>
      </header>
      <main className="mx-auto max-w-3xl p-4">
        <Routes>
          <Route path="/" element={<StatusPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </>
  )
}
