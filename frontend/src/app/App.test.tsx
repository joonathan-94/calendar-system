import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { texts } from '../shared/i18n/es'
import { STORAGE_KEY } from '../shared/theme/theme'
import { App } from './App'

function renderApp(path = '/') {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const ready = () => Promise.resolve(Response.json({ status: 'ok' }))

describe('App', () => {
  beforeEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.theme
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduce'),
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    vi.stubGlobal('fetch', vi.fn(ready))
  })

  it('muestra que el servicio está disponible', async () => {
    renderApp()

    expect(screen.getByText(texts.status.loading)).toBeInTheDocument()
    expect(await screen.findByText(texts.status.ready)).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith('/health/ready', expect.anything())
  })

  it('muestra el error y permite reintentar', async () => {
    const response = new Response('{}', { status: 503 })
    vi.mocked(fetch).mockResolvedValueOnce(response)
    renderApp()

    await userEvent.click(await screen.findByRole('button', { name: texts.status.retry }))

    expect(await screen.findByText(texts.status.ready)).toBeInTheDocument()
  })

  it('aplica y recuerda el tema elegido', async () => {
    renderApp()
    expect(screen.getByRole('radio', { name: texts.theme.system })).toBeChecked()

    await userEvent.click(screen.getByRole('radio', { name: texts.theme.dark }))

    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('dark')
  })

  it('recupera la elección guardada', () => {
    localStorage.setItem(STORAGE_KEY, 'light')
    renderApp()

    expect(screen.getByRole('radio', { name: texts.theme.light })).toBeChecked()
  })

  it('informa una ruta inexistente', () => {
    renderApp('/nada')

    expect(screen.getByRole('heading', { name: texts.notFound.title })).toBeInTheDocument()
  })
})
