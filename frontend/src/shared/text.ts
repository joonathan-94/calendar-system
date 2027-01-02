const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Si el texto contiene todas las palabras, sin distinguir tildes ni mayúsculas. */
export function matchesWords(text: string, query: string): boolean {
  const content = plain(text)
  return plain(query)
    .split(/\s+/)
    .every((word) => content.includes(word))
}
