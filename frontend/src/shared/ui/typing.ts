import { useEffect, useRef, useState } from 'react'

const TYPING_PAUSE = 300

/** Lo escrito en un buscador: espera una pausa para no consultar por cada letra. */
export function useTyping(value: string, onPause: (text: string) => void) {
  const [draft, setDraft] = useState({ text: value, value })
  const latest = useRef(onPause)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    latest.current = onPause
  })
  useEffect(() => () => clearTimeout(timer.current), [])
  // Si la búsqueda cambió por otro lado, como al quitar los filtros, se muestra la vigente.
  if (draft.value !== value) {
    setDraft({ text: draft.text.trim() === value ? draft.text : value, value })
  }
  function type(text: string) {
    setDraft({ text, value })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => latest.current(text.trim()), TYPING_PAUSE)
  }
  return [draft.text, type] as const
}
