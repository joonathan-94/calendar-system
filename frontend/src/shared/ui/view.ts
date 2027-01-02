import { useLocation, useNavigate, useSearchParams } from 'react-router'

/**
 * La vista abierta dentro de una pantalla (crear, editar…) vive en la dirección: el botón
 * atrás del navegador la cierra y el menú siempre vuelve a la lista.
 */
export function useView() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const opened = (useLocation().state as { opened?: boolean } | null)?.opened
  return {
    name: params.get('vista'),
    id: params.get('id'),
    open(name: string, id?: string, options?: { replace: boolean }) {
      const next = new URLSearchParams(params)
      next.set('vista', name)
      if (id) next.set('id', id)
      else next.delete('id')
      setParams(next, { ...options, state: { opened: true } })
    },
    close() {
      if (opened) return void navigate(-1)
      // Se entró directo a la vista: no hay una lista anterior a la que volver.
      const next = new URLSearchParams(params)
      next.delete('vista')
      next.delete('id')
      setParams(next, { replace: true })
    },
  }
}

/** La página de una lista también vive en la dirección: al volver, sigue donde estaba. */
export function usePageOffset(size: number): [number, (offset: number) => void] {
  const [params, setParams] = useSearchParams()
  const page = Math.max(1, Math.trunc(Number(params.get('pagina'))) || 1)
  return [
    (page - 1) * size,
    (offset) => {
      const next = new URLSearchParams(params)
      if (offset > 0) next.set('pagina', String(offset / size + 1))
      else next.delete('pagina')
      setParams(next, { replace: true })
    },
  ]
}
