import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  api,
  ApiError,
  type Booking,
  type BookingChanges,
  type BookingEvent,
  type BookingInput,
  type BookingStatus,
  type BookingStep,
  type CalendarField,
  type FieldType,
  type Me,
} from '../../shared/api/client'
import { formatDay } from '../../shared/dates'
import { texts } from '../../shared/i18n/es'

export const BOOKINGS_KEY = ['bookings']
const itemKey = (id: string) => [...BOOKINGS_KEY, 'item', id]
export const PAGE_SIZE = 50
/** El servidor admite hasta 62 días por consulta. */
export const MAX_DAYS = 62
/** Con texto devuelve pocas, y admite un año. */
export const MAX_SEARCH_DAYS = 366

export type BookingSearch = {
  from: string
  to: string
  status: BookingStatus | ''
  text: string
  offset: number
}

export function useBookings({ from, to, status, text, offset }: BookingSearch, enabled: boolean) {
  const query = new URLSearchParams({ from, to, limit: String(PAGE_SIZE), offset: String(offset) })
  if (status) query.set('status', status)
  if (text) query.set('q', text)
  const path = `/bookings?${query}`
  return useQuery({
    queryKey: [...BOOKINGS_KEY, path],
    queryFn: () => api<{ items: Booking[]; total: number }>('GET', path),
    placeholderData: keepPreviousData,
    enabled,
  })
}

const AFFECTED_FRESH = 60_000

/** Las que un cambio de horario, bloqueo, recurso o zona dejó sin atención. */
export function useAffected(offset = 0, enabled = true) {
  const path = `/bookings/affected?limit=${PAGE_SIZE}&offset=${offset}`
  return useQuery({
    queryKey: [...BOOKINGS_KEY, path],
    queryFn: () => api<{ items: Booking[]; total: number }>('GET', path),
    placeholderData: keepPreviousData,
    // Revisa todas las futuras: no se repite en cada pantalla que muestra el aviso.
    staleTime: AFFECTED_FRESH,
    enabled,
  })
}

const LIVE_INTERVAL = 60_000

/** `live` mantiene al día lo que se puede hacer según la hora; nunca mientras se edita. */
export function useBooking(id: string, live: boolean) {
  return useQuery({
    queryKey: itemKey(id),
    queryFn: () => api<Booking>('GET', `/bookings/${id}`),
    // Recargar a mitad de una edición cambiaría la versión vista y ocultaría un conflicto (DR-39).
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: live ? LIVE_INTERVAL : false,
  })
}

export function useBookingEvents(id: string, enabled: boolean) {
  return useQuery({
    queryKey: [...itemKey(id), 'events'],
    queryFn: async () =>
      (await api<{ items: BookingEvent[] }>('GET', `/bookings/${id}/events`)).items,
    enabled,
  })
}

export function useCreateBooking(me: Me) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: BookingInput) =>
      api<Booking>('POST', '/bookings', { body, csrf: me.csrf_token }),
    onSuccess: (created) => {
      client.setQueryData(itemKey(created.id), created)
      return client.invalidateQueries({ queryKey: BOOKINGS_KEY })
    },
  })
}

export type BookingAction =
  | { kind: 'change'; changes: Omit<BookingChanges, 'version'> }
  | { kind: 'cancel'; reason: string | null }
  | { kind: 'step'; step: BookingStep }

/** Cambia, atiende o cancela la versión que se está viendo (DR-39). */
export function useBookingAction(
  me: Me,
  { id, version }: Pick<Booking, 'id' | 'version'>,
  onOutdated?: () => void,
) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (action: BookingAction) => {
      const csrf = me.csrf_token
      switch (action.kind) {
        case 'change':
          return api<Booking>('PATCH', `/bookings/${id}`, {
            body: { ...action.changes, version },
            csrf,
          })
        case 'cancel':
          return api<Booking>('POST', `/bookings/${id}/cancel`, {
            body: { version, reason: action.reason },
            csrf,
          })
        case 'step':
          return api<Booking>('POST', `/bookings/${id}/${action.step}`, { body: { version }, csrf })
      }
    },
    onSuccess: (saved) => client.setQueryData(itemKey(id), saved),
    onError: (error) => isOutdated(error) && onOutdated?.(),
    // También si falló: la reserva pudo cambiar mientras se miraba.
    onSettled: () => client.invalidateQueries({ queryKey: BOOKINGS_KEY }),
  })
}

const hasCode = (error: Error | null, ...codes: string[]) =>
  error instanceof ApiError && codes.includes(error.code)

/** El horario elegido ya no sirve: hay que elegir otro. */
export const needsOtherSlot = (error: Error | null) =>
  hasCode(
    error,
    'BOOKING_TIME_CONFLICT',
    'BOOKING_SLOT_UNAVAILABLE',
    'BOOKING_OUT_OF_RANGE',
    'CONCURRENCY_CONFLICT',
  )

/** La reserva ya no está como se veía. */
export const isOutdated = (error: Error | null) =>
  hasCode(
    error,
    'BOOKING_VERSION_CONFLICT',
    'BOOKING_INVALID_TRANSITION',
    'BOOKING_CHANGE_WINDOW_CLOSED',
  )

/** Un dato del formulario como se lee; las listas ya traen su etiqueta. */
export function formatAnswer(type: FieldType, value: unknown): string {
  if (type === 'boolean') return value === true ? texts.bookings.yes : texts.bookings.no
  return type === 'date' ? formatDay(String(value)) : String(value)
}

/** Lo escrito en el formulario, antes de convertirlo. */
export type FormValues = { subject: string; extra: Record<string, string | boolean> }

export const emptyValues: FormValues = { subject: '', extra: {} }

export function toFormValues({ subject, extra_data }: Booking): FormValues {
  const extra = Object.entries(extra_data).map(([key, value]) => [
    key,
    typeof value === 'number' ? String(value) : value,
  ])
  return { subject, extra: Object.fromEntries(extra) as FormValues['extra'] }
}

export function toExtraData(
  fields: CalendarField[],
  { extra }: FormValues,
): BookingInput['extra_data'] {
  return Object.fromEntries(
    fields
      .filter((field) => field.is_active)
      .map(({ key, type }) => {
        const value = extra[key] ?? (type === 'boolean' ? false : '')
        if (value === '') return [key, null]
        return [key, type === 'number' ? Number(value) : value]
      }),
  )
}
