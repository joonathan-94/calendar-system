/** Propone nombre.apellido: "Tony Soprano" -> "tony.soprano". */
export function suggestUsername(fullName: string): string {
  const words = fullName
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
  // Con cuatro palabras o más se asumen dos nombres antes del primer apellido.
  const surname = words.length >= 4 ? words[2] : words[1]
  return [words[0], surname].filter(Boolean).join('.').slice(0, 40)
}
