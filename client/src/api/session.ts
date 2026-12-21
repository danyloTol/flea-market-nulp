const base = (import.meta.env?.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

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

// Serialize cookie changes between tabs where Web Locks are available.
export function withAuthLock<T>(task: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request('fmn-auth', task) : task()
}

export function refreshAccess() {
  refreshing ??= withAuthLock(async () => {
    const response = await fetch(base + '/auth/refresh', {
      method: 'POST', credentials: 'include', signal: AbortSignal.timeout(15000),
    })
    if (response.status === 401) return null
    if (!response.ok) throw new Error('Не вдалося оновити сесію')
    const { token } = await response.json()
    if (typeof token !== 'string' || !token) throw new Error('Відсутній токен')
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

export async function authFetch(url: string, options: RequestInit) {
  const session = active
  if (!session) return fetch(url, options)
  const headers = new Headers(options.headers)
  if (closing || headers.get('Authorization') !== 'Bearer ' + session.initial) {
    throw new Error('Сесія змінилася')
  }
  const send = (token: string) => {
    headers.set('Authorization', 'Bearer ' + token)
    return fetch(url, { ...options, headers })
  }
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
    const response = await fetch(base + '/auth/logout', {
      method: 'POST', credentials: 'include', signal: AbortSignal.timeout(15000),
    })
    if (response.status !== 204) throw new Error('Не вдалося завершити сесію')
    forgetSession()
    channel?.postMessage('changed')
  }).finally(() => { closing = undefined })
  return closing
}
