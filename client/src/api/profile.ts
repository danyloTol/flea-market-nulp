import { authFetch } from './session.ts'
export const LPNU_INSTITUTES = [
  'ІАДР',
  'ІБІБ',
  'ІВБІ',
  'ІГДГ',
  'ІГСН',
  'ІНЕМ',
  'ІЕСК',
  'ІКТЕ',
  'ІКНІ',
  'ІКТА',
  'ІМІТ',
  'ІПМТ',
  'ІППО',
  'ІМФН',
  'ІХХТ',
] as const

export type LpnuInstitute = (typeof LPNU_INSTITUTES)[number]

export interface CurrentProfile {
  id: string
  name: string
  email: string
  telegram: string | null
  institute: string | null
  role?: 'USER' | 'MODERATOR'
}

export interface UpdateProfilePayload {
  telegram: string | null
  institute: LpnuInstitute | null
}

export type ProductStatus = 'ACTIVE' | 'SOLD'

export interface ProfileProduct {
  id: string
  userId: string
  title: string
  price: number
  status: ProductStatus
  images: string[]
  location: string
  createdAt: string
}

export class ProfileApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ProfileApiError'
    this.status = status
  }
}

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

async function request(path: string, token: string, options: RequestInit = {}): Promise<Response> {
  if (!token.trim()) throw new ProfileApiError(401, 'Увійдіть, щоб продовжити.')
  const response = await authFetch(`${apiBaseUrl}${path}`, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${token}` },
  })
  if (!response.ok) {
    let message = 'Не вдалося виконати запит. Спробуйте ще раз.'
    try {
      const body: unknown = await response.json()
      if (body && typeof body === 'object' && 'message' in body && typeof body.message === 'string') {
        message = body.message
      }
    } catch {}
    throw new ProfileApiError(response.status, message)
  }
  return response
}

function parseCurrentProfile(profile: unknown): CurrentProfile {
  if (!profile || typeof profile !== 'object') throw new Error('Некоректна відповідь сервера')
  const value = profile as Partial<CurrentProfile>
  if (
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.email !== 'string' ||
    !(value.telegram === null || typeof value.telegram === 'string') ||
    !(value.institute === null || typeof value.institute === 'string') ||
    (value.role !== undefined && value.role !== 'USER' && value.role !== 'MODERATOR')
  ) {
    throw new Error('Некоректна відповідь сервера')
  }
  return value as CurrentProfile
}

export async function getCurrentProfile(token: string, signal?: AbortSignal): Promise<CurrentProfile> {
  const response = await request('/auth/me', token, { signal })
  const profile: unknown = await response.json()
  return parseCurrentProfile(profile)
}

export async function updateCurrentProfile(
  token: string,
  payload: UpdateProfilePayload,
  signal?: AbortSignal,
): Promise<CurrentProfile> {
  const response = await request('/auth/me', token, {
    method: 'PATCH',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const body: unknown = await response.json()
  const rawProfile = body && typeof body === 'object' && 'user' in body ? body.user : body
  return parseCurrentProfile(rawProfile)
}

export function isProfileProduct(value: unknown): value is ProfileProduct {
  if (!value || typeof value !== 'object') return false
  const product = value as Partial<ProfileProduct>
  return (
    typeof product.id === 'string' &&
    typeof product.userId === 'string' &&
    typeof product.title === 'string' &&
    typeof product.price === 'number' &&
    Number.isFinite(product.price) &&
    (product.status === 'ACTIVE' || product.status === 'SOLD') &&
    Array.isArray(product.images) &&
    product.images.every((image) => typeof image === 'string') &&
    typeof product.location === 'string' &&
    typeof product.createdAt === 'string'
  )
}

export async function getOwnProducts(token: string, signal?: AbortSignal): Promise<ProfileProduct[]> {
  const products = new Map<string, ProfileProduct>()
  let page = 1
  let totalPages = 1
  do {
    const response = await request(`/products/mine?page=${page}&limit=50`, token, { signal })
    const body: unknown = await response.json()
    if (
      !body ||
      typeof body !== 'object' ||
      !('data' in body) ||
      !Array.isArray(body.data) ||
      !body.data.every(isProfileProduct) ||
      !('pagination' in body) ||
      !body.pagination ||
      typeof body.pagination !== 'object' ||
      !('totalPages' in body.pagination) ||
      !Number.isSafeInteger(body.pagination.totalPages) ||
      Number(body.pagination.totalPages) < 0
    ) {
      throw new Error('Некоректна відповідь сервера')
    }
    for (const product of body.data) products.set(product.id, product)
    totalPages = Number(body.pagination.totalPages)
    page += 1
  } while (page <= totalPages)
  return Array.from(products.values())
}

export async function changeProductStatus(
  token: string,
  id: string,
  status: ProductStatus,
  signal?: AbortSignal,
): Promise<ProfileProduct> {
  const response = await request(`/products/${encodeURIComponent(id)}/status`, token, {
    method: 'PATCH',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  })
  const body: unknown = await response.json()
  if (
    !body ||
    typeof body !== 'object' ||
    !('product' in body) ||
    !isProfileProduct(body.product) ||
    body.product.id !== id ||
    body.product.status !== status
  ) {
    throw new Error('Некоректна відповідь сервера')
  }
  return body.product
}

export async function deleteProfileProduct(token: string, id: string, signal?: AbortSignal): Promise<void> {
  await request(`/products/${encodeURIComponent(id)}`, token, { method: 'DELETE', signal })
}
