import { readFileSync } from 'node:fs'

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { Me } from '../../shared/api/client'
import { texts } from '../../shared/i18n/es'
import { ArticleBody } from './ArticleBody'
import { articles, readableArticles, searchArticles } from './articles'

const withPermissions = (...permissions: Me['permissions']) => ({ permissions }) as Me
const slugs = (list: { slug: string }[]) => list.map(({ slug }) => slug)
const PUBLIC = ['ingreso', 'servicio']
const SESSION = [...PUBLIC, 'cuenta', 'zonas-horarias']

function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  return typeof value === 'object' && value !== null ? Object.values(value).flatMap(strings) : []
}

describe('TC-HELP: artículos', () => {
  it.each([
    ['sin sesión', null, PUBLIC],
    ['sin permisos', withPermissions(), SESSION],
    ['usuarios', withPermissions('users.manage'), [...SESSION, 'usuarios', 'roles', 'actividad']],
    [
      'catálogo',
      withPermissions('catalog.manage'),
      [...SESSION, 'calendarios', 'recursos', 'formularios', 'casos'],
    ],
    ['horarios', withPermissions('availability.manage'), [...SESSION, 'horarios', 'bloqueos']],
    ['reservar', withPermissions('bookings.create'), [...SESSION, 'reservar']],
    ['reservas', withPermissions('bookings.read_own'), [...SESSION, 'reservas']],
    ['atención', withPermissions('bookings.close'), [...SESSION, 'atencion']],
    [
      'afectadas',
      withPermissions('bookings.read_all'),
      [...SESSION, 'afectadas', 'agenda', 'inicio'],
    ],
    ['reportes', withPermissions('reports.read'), [...SESSION, 'reportes']],
    ['pantalla', withPermissions('display.read'), [...SESSION, 'pantalla']],
    ['empresa', withPermissions('settings.manage'), [...SESSION, 'empresa', 'seguridad']],
  ])('muestra exactamente los que corresponden: %s', (_, me, expected) => {
    expect(slugs(readableArticles(me))).toEqual(expected)
  })

  it('toda pantalla de la aplicación tiene su artículo', () => {
    const source = readFileSync('src/app/App.tsx', 'utf8')
    const screens = [...source.matchAll(/(?:path="|useMatch\(')(\/[^"']+)/g)]
      .map(([, path]) => path!)
      .filter((path) => !path.startsWith('/ayuda'))

    expect(screens.length).toBeGreaterThan(3)
    expect(new Set(screens)).toEqual(new Set(articles.flatMap((article) => article.screens)))
  })

  it('no tiene enlaces rotos ni encabezados incompletos', () => {
    for (const { title, access, body } of articles) {
      expect(title).not.toBe('')
      expect(access).not.toBe('')
      for (const [, target] of body.matchAll(/\]\((.+?)\)/g))
        expect(slugs(articles)).toContain(target)
    }
  })

  it('nombra los botones y campos igual que la interfaz', () => {
    const labels = new Set(strings(texts))
    for (const { body } of articles) {
      for (const [, label] of body.matchAll(/\*\*(.+?)\*\*/g)) expect(labels).toContain(label)
    }
  })

  it('busca sin distinguir tildes ni mayúsculas', () => {
    expect(slugs(searchArticles(articles, 'CONTRASENA temporal'))).toContain('usuarios')
    expect(searchArticles(articles, 'xyzw')).toEqual([])
    expect(searchArticles(articles, ' ')).toEqual(articles)
  })

  it('escribe el HTML como texto', () => {
    const article = { ...articles[0]!, body: '<img src=x> y **negrita**' }
    const { container } = render(
      <ArticleBody article={article} heading="h2" linkTo={(_, label) => label} />,
    )
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText('negrita')).toBeInTheDocument()
  })
})
