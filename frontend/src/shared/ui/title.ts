import { useEffect } from 'react'

import { texts } from '../i18n/es'

let company: string = texts.appName
let page = ''

function update() {
  document.title = page ? `${page} · ${company}` : company
}

export function setCompanyTitle(name: string) {
  company = name
  update()
}

/** Cada pantalla se distingue en la pestaña y al leerla en voz alta (WCAG 2.4.2). */
export function usePageTitle(title: string) {
  useEffect(() => {
    page = title
    update()
    return () => {
      page = ''
      update()
    }
  }, [title])
}
