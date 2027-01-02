import type { components } from './schema'

type Schemas = components['schemas']
export type Me = Schemas['MeOut']
export type Role = Schemas['Role']
export type Permission = Schemas['Permission']
export type RoleList = Schemas['RoleListOut']
export type CustomRole = Schemas['CustomRoleOut']
export type SecurityRules = Schemas['SecurityOut']
export type Session = Schemas['SessionOut']
export type ActivityList = Schemas['ActivityListOut']
export type Action = Schemas['Action']
export type CalendarDefaults = Schemas['CalendarDefaults']
export type Company = Schemas['CompanyOut']
/** Cuántas reservas dejó fuera un cambio de horario, bloqueo, recurso o zona (DR-36). */
export type Affected = Pick<Schemas['BlocksCreatedOut'], 'affected'>
export type Branding = Schemas['BrandingOut']
export type BrandingSettings = Schemas['BrandingSettingsOut']
export type AssetKind = Schemas['AssetKind']
export type Calendar = Schemas['CalendarOut']
export type CalendarColor = Schemas['CalendarColor']
export type Resource = Schemas['ResourceOut']
export type CalendarField = Schemas['FieldOut']
export type FieldInput = Schemas['FieldIn']
export type FieldType = Schemas['FieldType']
export type Template = Schemas['Template']
export type FromTemplate = Schemas['FromTemplateIn']
export type Availability = Schemas['AvailabilityOut']
export type WeeklyWindow = Schemas['WindowOut']
export type AvailabilityBlock = Schemas['BlockOut']
export type BlockInput = Schemas['BlockIn']
export type Slot = Schemas['SlotOut']
export type Booking = Schemas['BookingOut']
export type BookingInput = Schemas['BookingIn']
export type BookingChanges = Schemas['BookingChangesIn']
export type BookingStatus = Schemas['BookingStatus']
export type Agenda = Schemas['AgendaOut']
export type AgendaBooking = Schemas['AgendaBookingOut']
export type AgendaResource = Schemas['AgendaResourceOut']
export type Display = Schemas['DisplayOut']
export type DisplayEntry = Schemas['DisplayEntryOut']
export type BookingStep = Schemas['Step']
export type BookingEvent = Schemas['EventOut']
export type Dashboard = Schemas['DashboardOut']
export type Report = Schemas['ReportOut']
export type Period = Schemas['PeriodOut']
export type User = Schemas['ManagedUserOut']
export type UserList = Schemas['UserListOut']
export type UserCreated = Schemas['UserCreatedOut']
export type TemporaryPassword = Schemas['TemporaryPasswordOut']

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly title: string,
  ) {
    super(code)
  }
}

async function toError(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as { code?: string; title?: string }
    return new ApiError(response.status, body.code ?? 'UNKNOWN', body.title ?? '')
  } catch {
    return new ApiError(response.status, 'UNKNOWN', '')
  }
}

async function send(path: string, init?: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(`/api/v1${path}`, init)
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', '')
  }
  if (!response.ok) throw await toError(response)
  return response
}

export async function api<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  options: { body?: unknown; csrf?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = {}
  const { body } = options
  const isFile = body instanceof Blob
  if (body !== undefined) headers['Content-Type'] = isFile ? body.type : 'application/json'
  if (options.csrf) headers['X-CSRF-Token'] = options.csrf
  const response = await send(path, {
    method,
    headers,
    body: body === undefined || isFile ? body : JSON.stringify(body),
  })
  return (response.status === 204 ? undefined : await response.json()) as T
}

/** Guarda un archivo que el servidor prepara en el momento; si falla, se sabe por qué. */
export async function download(path: string): Promise<void> {
  const response = await send(path)
  const [, name] = /filename="(.+)"/.exec(response.headers.get('Content-Disposition') ?? '') ?? []
  const url = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = name ?? ''
  link.click()
  URL.revokeObjectURL(url)
}

const MAX_PAGE = 100

/** Reúne todas las páginas de un listado que la pantalla necesita completo. */
export async function apiAll<T>(path: string, filters: Record<string, string> = {}): Promise<T[]> {
  const items: T[] = []
  const query = new URLSearchParams(filters)
  query.set('limit', String(MAX_PAGE))
  for (;;) {
    query.set('offset', String(items.length))
    const page = await api<{ items: T[]; total: number }>('GET', `${path}?${query}`)
    items.push(...page.items)
    if (page.items.length === 0 || items.length >= page.total) return items
  }
}
