import { expect, it } from 'vitest'

import { suggestUsername } from './username'

it.each([
  ['Tony Soprano', 'tony.soprano'],
  ['  José Muñoz Díaz ', 'jose.munoz'],
  ['Juan Pablo Pérez Soto', 'juan.perez'],
  ['Recepción', 'recepcion'],
  ['', ''],
])('sugiere un nombre de usuario para "%s"', (name, expected) => {
  expect(suggestUsername(name)).toBe(expected)
})
