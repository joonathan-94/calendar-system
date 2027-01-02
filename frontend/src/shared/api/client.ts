import type { components } from './schema'

type Schemas = components['schemas']
export type Me = Schemas['MeOut']
export type Role = Schemas['Role']
export type Company = Schemas['CompanyOut']
export type Branding = Schemas['BrandingOut']
export type BrandingSettings = Schemas['BrandingSettingsOut']
export type AssetKind = Schemas['AssetKind']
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
  let response: Response
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      headers,
      body: body === undefined || isFile ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', '')
  }
  if (!response.ok) throw await toError(response)
  return (response.status === 204 ? undefined : await response.json()) as T
}
