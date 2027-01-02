import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'

import { App } from './app/App'
import { createQueryClient } from './app/queryClient'
import './index.css'
import { loadReading } from './shared/theme/reading'
import { loadTheme } from './shared/theme/theme'

loadTheme()
loadReading()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      {/* Los filtros viven en la dirección: cada cambio parte del anterior ya aplicado. */}
      <BrowserRouter useTransitions={false}>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
