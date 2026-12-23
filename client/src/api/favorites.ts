import { ensureOk, invalidResponse, readJson } from './http.ts'
import { authFetch } from './session.ts'
import type { ProductsResponse, Product } from './products'

type FavoritesPage = Omit<ProductsResponse, 'data'> & {
  data: (Product & { status: 'ACTIVE' | 'SOLD' })[]
}

export async function getFavorites(token: string, page: number, limit: number, signal: AbortSignal) {
  const response = await authFetch(`/favorites?page=${page}&limit=${limit}`, token, { signal })
  const result = await readJson<FavoritesPage>(response)
  if (!Array.isArray(result.data) || !result.data.every(item => typeof item?.id === 'string') ||
      result.pagination?.page !== page || !Number.isSafeInteger(result.pagination.totalPages) ||
      result.pagination.totalPages < 0) throw invalidResponse()
  return result
}

export async function getFavoriteIds(token: string, signal: AbortSignal) {
  const ids = new Set<string>()
  for (let page = 1; ; page++) {
    signal.throwIfAborted()
    const { data, pagination } = await getFavorites(token, page, 50, signal)
    for (const item of data) ids.add(item.id)
    if (page >= pagination.totalPages) return ids
  }
}

export async function setFavorite(token: string, id: string, saved: boolean, signal: AbortSignal) {
  const response = await authFetch('/favorites/' + encodeURIComponent(id), token, {
    method: saved ? 'POST' : 'DELETE', signal,
  })
  await ensureOk(response)
  if (response.status !== 204) throw invalidResponse()
}
