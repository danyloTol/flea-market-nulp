import { apiFetch, ApiError, ensureOk, invalidResponse, readJson } from './http.ts'

// Keep the React session stable while rotating the bearer used on the wire.
let active: { initial: string; bearer: string; end: () => void } | null = null
let refreshing: Promise<string | null> | undefined
const channel = typeof window !== 'undefined' && 'BroadcastChannel' in window
  ? new BroadcastChannel('fmn-session') : null
channel?.addEventListener('message', () => forgetSession())

let closing: Promise<void> | undefined

export function startSession(token: string, end: () => void, notify = false) {
  if (notify) channel?.postMessage('changed')
  active = { initial: token, bearer: token, end }
}

export function forgetSession() {
  active?.end()
  active = null
}

export function endRevokedSession(token: string) {
  if (active?.initial !== token) return
  forgetSession()
  channel?.postMessage('changed')
}

// Serialize cookie changes between tabs where Web Locks are available.
function withAuthLock<T>(task: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request('fmn-auth', task) : task()
}

export function refreshAccess() {
  refreshing ??= withAuthLock(async () => {
    const response = await apiFetch('/auth/refresh', {
      method: 'POST', credentials: 'include', signal: AbortSignal.timeout(15000),
    })
    if (response.status === 401) return null
    const { token } = await readJson<{ token?: string }>(response, 'Не вдалося оновити сесію')
    if (typeof token !== 'string' || !token) throw invalidResponse('Відсутній токен')
    return token
  }).finally(() => { refreshing = undefined })
  return refreshing
}

// This comparison only prevents retrying a request under another session.
// The server verifies the signature and checks the session on every request.
function sessionId(token: string): string {
  const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
  return JSON.parse(atob(payload)).sessionId
}

export function submitCredentials(mode: 'login' | 'register', payload: {
  email: string
  password: string
  name?: string
}) {
  return withAuthLock(() => apiFetch('/auth/' + mode, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }))
}

export async function authFetch(path: string, token: string, options: RequestInit = {}) {
  const session = active
  if (closing || (session && token !== session.initial)) {
    throw new ApiError(0, 'Сесія змінилася', 'session')
  }
  const send = (bearer: string) => {
    const headers = new Headers(options.headers)
    headers.set('Authorization', 'Bearer ' + bearer)
    return apiFetch(path, { ...options, headers })
  }
  // During restoration /auth/me runs before React has an active session.
  if (!session) return send(token)
  const sent = session.bearer
  const result = await send(sent)
  if (result.status !== 401 || active !== session || closing) return result
  options.signal?.throwIfAborted()
  if (sent === session.bearer) {
    const next = await refreshAccess()
    if (active !== session || closing) return result
    if (!next || !sessionId(next) || sessionId(next) !== sessionId(sent)) {
      forgetSession()
      return result
    }
    session.bearer = next
  }
  const retry = await send(session.bearer)
  if (retry.status === 401 && active === session) forgetSession()
  return retry
}

export function logoutSession() {
  closing ??= withAuthLock(async () => {
    const response = await apiFetch('/auth/logout', {
      method: 'POST', credentials: 'include', signal: AbortSignal.timeout(15000),
    })
    await ensureOk(response)
    if (response.status !== 204) throw invalidResponse('Не вдалося завершити сесію')
    forgetSession()
    channel?.postMessage('changed')
  }).finally(() => { closing = undefined })
  return closing
}
