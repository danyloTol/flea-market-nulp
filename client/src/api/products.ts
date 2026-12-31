import { apiFetch, invalidResponse, readJson } from './http.ts'
import { authFetch } from './session.ts'
import type { FilterOption } from '../types/filters'

export interface ProductCategory {
  id: string
  name: string
  slug: string
}

export type ProductCondition = 'NEW' | 'USED' | null

export interface Product {
  condition?: ProductCondition
  id: string
  title: string
  price: number
  images: string[]
  location: string
  category: ProductCategory
  createdAt: string
}

export interface ProductsResponse {
  data: Product[]
  pagination: {
    total: number
    page: number
    limit: number
    totalPages: number
  }
}

interface ProductsQuery {
  condition?: string
  sortBy?: 'price' | 'createdAt'
  order?: 'asc' | 'desc'
  search?: string
  categoryId?: string
  location?: string
  minPrice?: string
  maxPrice?: string
  page: number
  limit: number
}

export interface SellerPageData extends ProductsResponse {
  profile: { id: string; name: string; avatarUrl: string | null; institute: string | null; createdAt: string }
}

export async function getSeller(id: string, page: number, signal: AbortSignal, sort: 'newest' | 'asc' | 'desc' = 'newest') {
  const response = await apiFetch('/users/' + encodeURIComponent(id) + '?page=' + page + '&sort=' + encodeURIComponent(sort), { signal })
  if (response.status === 404) return null
  const result = await readJson<SellerPageData>(response)
  if (result.profile?.id !== id || typeof result.profile.name !== 'string' ||
      !Number.isFinite(Date.parse(result.profile.createdAt)) || !Array.isArray(result.data) ||
      !Number.isInteger(result.pagination?.totalPages)) throw invalidResponse()
  return result
}

export interface CatalogOptions {
  categories: FilterOption[]
  locations: FilterOption[]
}

export interface CreateProductPayload {
  condition?: ProductCondition
  title: string
  description: string
  price: number
  location: string
  categoryId: string
  images: string[]
}

export async function getCategories(signal?: AbortSignal): Promise<ProductCategory[]> {
  const response = await apiFetch('/categories', { signal })
  const { data } = await readJson<{ data: unknown }>(response, 'Не вдалося отримати категорії')
  if (!Array.isArray(data) || !data.every(item =>
    typeof item?.id === 'string' && typeof item.name === 'string' && typeof item.slug === 'string'
  )) throw invalidResponse('Некоректний формат категорій')
  return data
}

export function createProductsQuery(query: ProductsQuery): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  return params.toString()
}

export async function getProducts(
  query: string,
  signal?: AbortSignal,
): Promise<ProductsResponse> {
  const response = await apiFetch(`/products?${query}`, { signal })
  const result = await readJson<ProductsResponse>(response, 'Не вдалося завантажити оголошення')
  if (!Array.isArray(result.data) || !Number.isInteger(result.pagination?.totalPages)) throw invalidResponse()
  return result
}

export async function getDirectory(signal?: AbortSignal) {
  const response = await apiFetch('/categories?catalog=1', { signal })
  const result = await readJson<{
    data: ProductCategory[]
    locations: { name: string; kind: string }[]
    legacy: string[]
  }>(response)
  if (!Array.isArray(result?.data) || !result.data.every(c =>
      typeof c?.id === 'string' && typeof c.name === 'string' && typeof c.slug === 'string') ||
      !Array.isArray(result.locations) || !result.locations.every(l =>
        typeof l?.name === 'string' && ['campus', 'dorm', 'other'].includes(l.kind)) ||
      !Array.isArray(result.legacy) || !result.legacy.every(value => typeof value === 'string'))
    throw invalidResponse()
  return {
    categories: result.data,
    locations: result.locations.map(({ name, kind }) => ({ id: name, label: name, kind })),
    legacy: result.legacy.map(name => ({ id: name, label: name, kind: 'legacy' })),
  }
}

export async function getCatalogOptions(signal?: AbortSignal): Promise<CatalogOptions> {
  const { categories, locations, legacy } = await getDirectory(signal)
  return {
    categories: [{ id: 'all', label: 'Усі категорії' }, ...categories.map(c => ({ id: c.id, label: c.name }))],
    locations: [{ id: 'all', label: 'Усі локації' }, ...locations, ...legacy],
  }
}

export async function uploadProductImage(file: File, token: string): Promise<string> {
  const formData = new FormData()
  formData.append('image', file)

  const response = await authFetch('/upload', token, {
    method: 'POST',
    body: formData,
  })
  const data = await readJson<{ url?: unknown }>(response, 'Не вдалося завантажити фотографію.')
  if (typeof data?.url !== 'string' || !data.url.trim()) {
    throw invalidResponse('Сервер не повернув посилання на завантажене фото.')
  }

  return data.url
}

export async function createProduct(payload: CreateProductPayload, token: string): Promise<string> {
  const response = await authFetch('/products', token, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
  const data = await readJson<{ product?: { id?: unknown } }>(response, 'Не вдалося опублікувати оголошення.')
  if (response.status !== 201) throw invalidResponse('Не вдалося підтвердити створення оголошення.')

  const id = data?.product?.id
  if (typeof id !== 'string' || !id.trim()) {
    throw invalidResponse('Сервер не повернув ID створеного оголошення.')
  }

  return id
}

export async function editProduct(
  id: string, initial: CreateProductPayload, values: CreateProductPayload, token: string,
) {
  const changes = Object.fromEntries(Object.entries(values).filter(([key, value]) => {
    if (key === 'images') {
      return values.images.length !== initial.images.length ||
        values.images.some((url, index) => url !== initial.images[index])
    }
    return initial[key as keyof CreateProductPayload] !== value
  }))
  if (!Object.keys(changes).length) return
  const response = await authFetch('/products/' + encodeURIComponent(id), token, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(changes),
    signal: AbortSignal.timeout(15000),
  })
  const data = await readJson<{ product?: { id?: string } }>(response, 'Не вдалося зберегти зміни.')
  if (data.product?.id !== id) throw invalidResponse()
}
