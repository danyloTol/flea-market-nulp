import { ApiError, ensureOk, invalidResponse, readJson } from './http.ts'
import { authFetch, endRevokedSession } from './session.ts'

export interface CurrentProfile {
  avatarUrl?: string | null
  showEmail?: boolean
  showTelegram?: boolean
  id: string
  name: string
  email: string
  telegram: string | null
  institute: string | null
  role?: 'USER' | 'MODERATOR'
}

export type ProductStatus = 'ACTIVE' | 'SOLD'

export interface ProfileProduct {
  hiddenReason?: string | null
  id: string
  userId: string
  title: string
  price: number
  status: ProductStatus
  images: string[]
  location: string
  createdAt: string
}

async function request(path: string, token: string, options: RequestInit = {}): Promise<Response> {
  if (!token.trim()) throw new ApiError(401, 'Увійдіть, щоб продовжити.')
  const response = await authFetch(path, token, options)
  await ensureOk(response)
  return response
}

function parseCurrentProfile(profile: unknown): CurrentProfile {
  if (!profile || typeof profile !== 'object') throw invalidResponse()
  const value = profile as Partial<CurrentProfile>
  if (
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.email !== 'string' ||
    (value.avatarUrl != null && typeof value.avatarUrl !== 'string') ||
    (value.showEmail !== undefined && typeof value.showEmail !== 'boolean') ||
    (value.showTelegram !== undefined && typeof value.showTelegram !== 'boolean') ||
    !(value.telegram === null || typeof value.telegram === 'string') ||
    !(value.institute === null || typeof value.institute === 'string') ||
    (value.role !== undefined && value.role !== 'USER' && value.role !== 'MODERATOR')
  ) {
    throw invalidResponse()
  }
  return value as CurrentProfile
}

type ProfileChanges = Partial<Pick<CurrentProfile, 'name' | 'telegram' | 'institute' | 'showEmail' | 'showTelegram'>>

export async function saveProfile(token: string, changes: ProfileChanges) {
  const response = await request('/users/me', token, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes),
  })
  return parseCurrentProfile(await readJson(response))
}

export async function saveAvatar(token: string, image: File | null) {
  const body = new FormData()
  if (image) body.append('image', image)
  const response = await request('/users/me/avatar', token, image ? { method: 'PUT', body } : { method: 'DELETE' })
  const { avatarUrl } = await readJson<{ avatarUrl?: unknown }>(response)
  if (avatarUrl !== null && typeof avatarUrl !== 'string') throw invalidResponse()
  return avatarUrl
}

export async function changePassword(token: string, currentPassword: string, newPassword: string) {
  await confirmAccountAction(token, '/users/me/password', 'PATCH', { currentPassword, newPassword })
}

export async function deleteAccount(token: string, currentPassword: string) {
  await confirmAccountAction(token, '/users/me', 'DELETE', { currentPassword })
}

async function confirmAccountAction(token: string, path: string, method: string, data: Record<string, string>) {
  const response = await request(path, token, {
    method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  })
  if (response.status !== 204) throw invalidResponse()
  endRevokedSession(token)
}

export async function getCurrentProfile(token: string, signal?: AbortSignal): Promise<CurrentProfile> {
  const response = await request('/auth/me', token, { signal })
  const profile: unknown = await readJson(response)
  return parseCurrentProfile(profile)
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
    const body: unknown = await readJson(response)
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
      throw invalidResponse()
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
  const body: unknown = await readJson(response)
  if (
    !body ||
    typeof body !== 'object' ||
    !('product' in body) ||
    !isProfileProduct(body.product) ||
    body.product.id !== id ||
    body.product.status !== status
  ) {
    throw invalidResponse()
  }
  return body.product
}

export async function deleteProfileProduct(token: string, id: string, signal?: AbortSignal): Promise<void> {
  await request(`/products/${encodeURIComponent(id)}`, token, { method: 'DELETE', signal })
}
