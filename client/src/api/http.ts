const baseUrl = (import.meta.env?.VITE_API_BASE_URL?.trim() || '/api').replace(/\/+$/, '')

export function apiFetch(path: string, options: RequestInit = {}) {
  if (!path.startsWith('/') || path.startsWith('//')) {
    throw new Error('Expected an API-relative path')
  }
  return fetch(baseUrl + path, options).catch(error => { throw transportError(error) })
}

type ErrorKind = 'http' | 'network' | 'timeout' | 'invalid-response' | 'session'

export class ApiError extends Error {
  readonly status: number
  readonly kind: ErrorKind

  constructor(status: number, message: string, kind: ErrorKind = 'http', cause?: unknown) {
    super(message, { cause })
    this.name = 'ApiError'
    this.status = status
    this.kind = kind
  }
}

function transportError(error: unknown) {
  if (error instanceof Error && error.name === 'AbortError') return error
  if (error instanceof Error && error.name === 'TimeoutError') {
    return new ApiError(0, 'Сервер не відповів вчасно. Спробуйте ще раз.', 'timeout', error)
  }
  return new ApiError(0, 'Не вдалося підключитися до сервера. Перевірте з’єднання.', 'network', error)
}

const messages: Record<number, string> = {
  401: 'Увійдіть в акаунт, щоб продовжити.',
  403: 'У вас немає доступу до цієї дії.',
  413: 'Файл завеликий. Виберіть менший файл.',
  429: 'Забагато запитів. Спробуйте пізніше.',
  502: 'Сервер тимчасово недоступний. Спробуйте ще раз за хвилину.',
  503: 'Сервіс тимчасово недоступний. Спробуйте пізніше.',
  504: 'Сервер не відповів вчасно. Спробуйте ще раз.',
}

export function invalidResponse(message = 'Некоректна відповідь сервера') {
  return new ApiError(0, message, 'invalid-response')
}

export async function ensureOk(response: Response, fallback = 'Не вдалося виконати запит. Спробуйте ще раз.') {
  if (response.ok) return
  let message = messages[response.status] ?? fallback
  try {
    const body = await response.json()
    if (typeof body?.message === 'string' && body.message.trim() && ![502, 503, 504].includes(response.status)) {
      message = body.message
    }
  } catch (error) {
    // A gateway may return HTML. Keep the HTTP status even without JSON.
    if (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name)) throw transportError(error)
  }
  throw new ApiError(response.status, message)
}

export async function readJson<T>(response: Response, fallback?: string): Promise<T> {
  await ensureOk(response, fallback)
  try {
    const data = await response.json()
    if (!data || typeof data !== 'object') throw invalidResponse()
    return data
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (error instanceof SyntaxError) throw invalidResponse()
    throw transportError(error)
  }
}
