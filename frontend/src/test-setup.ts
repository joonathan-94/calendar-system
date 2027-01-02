import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// jsdom no implementa <dialog>; el comportamiento real se prueba con Playwright.
HTMLDialogElement.prototype.show = function () {
  this.open = true
}
HTMLDialogElement.prototype.showModal = HTMLDialogElement.prototype.show
HTMLDialogElement.prototype.close = function () {
  this.open = false
}

window.scrollTo = () => {}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
