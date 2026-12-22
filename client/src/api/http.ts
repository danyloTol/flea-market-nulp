const baseUrl = (import.meta.env?.VITE_API_BASE_URL?.trim() || '/api').replace(/\/+$/, '')

export function apiFetch(path: string, options: RequestInit = {}) {
  if (!path.startsWith('/') || path.startsWith('//')) {
    throw new Error('Expected an API-relative path')
  }
  return fetch(baseUrl + path, options)
}
