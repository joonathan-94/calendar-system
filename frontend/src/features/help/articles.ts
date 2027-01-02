import type { Me } from '../../shared/api/client'

export type Access = 'public' | 'session' | Me['permissions'][number]
export type Article = {
  slug: string
  title: string
  access: Access
  /** Rutas de las pantallas que explica. */
  screens: string[]
  body: string
}

const files = import.meta.glob<string>('./content/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})

/** El nombre del archivo define el orden y la dirección: `03-cuenta.md` → `cuenta`. */
function parse(path: string, source: string): Article {
  const [, header = '', body = ''] = source.replaceAll('\r\n', '\n').split(/^---\n/m, 3)
  const field = (name: string) => new RegExp(`^${name}: *(.*)$`, 'm').exec(header)?.[1] ?? ''
  return {
    slug: /\d+-(.+)\.md$/.exec(path)![1]!,
    title: field('titulo'),
    access: field('permiso') as Access,
    screens: field('pantallas').split(' ').filter(Boolean),
    body: body.trim(),
  }
}

export const articles: Article[] = Object.entries(files)
  .toSorted(([a], [b]) => a.localeCompare(b))
  .map(([path, source]) => parse(path, source))

/** Filtra por claridad, no por seguridad: el manual no contiene datos sensibles. */
export function readableArticles(me: Me | null): Article[] {
  return articles.filter(
    ({ access }) =>
      access === 'public' ||
      (me !== null && (access === 'session' || me.permissions.includes(access))),
  )
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Artículos que contienen todas las palabras, sin distinguir tildes ni mayúsculas. */
export function searchArticles(list: Article[], query: string): Article[] {
  const words = plain(query).split(/\s+/).filter(Boolean)
  return list.filter(({ title, body }) => {
    const content = plain(`${title} ${body}`)
    return words.every((word) => content.includes(word))
  })
}
