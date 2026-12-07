import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

/** Key shared across auth and API requests. */
export const AUTH_TOKEN_KEY = 'token'
const AUTH_USER_KEY = 'fmn:auth-user'

export type AuthUser = {
  id?: string | number
  name: string
  email?: string
  avatarUrl?: string
}

type AuthSession = {
  token: string
  user: AuthUser | null
}

type AuthContextValue = {
  token: string | null
  user: AuthUser | null
  isAuthenticated: boolean
  isLoading: boolean
  signIn: (token: string, user: AuthUser) => void
  logout: () => void
}

interface MeApiResponse {
  id?: string | number
  _id?: string
  name?: string
  email?: string
  avatarUrl?: string
  user?: {
    id?: string | number
    _id?: string
    name?: string
    email?: string
    avatarUrl?: string
  }
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

function readStoredSession(): AuthSession | null {
  if (typeof window === 'undefined') return null

  try {
    const token = localStorage.getItem(AUTH_TOKEN_KEY)
    const storedUser = localStorage.getItem(AUTH_USER_KEY)
    if (!token?.trim()) return null
    if (!storedUser) return { token, user: null }

    let parsed: unknown
    try {
      parsed = JSON.parse(storedUser)
    } catch {
      return { token, user: null }
    }
    if (!parsed || typeof parsed !== 'object') return { token, user: null }

    const record = parsed as Record<string, unknown>
    if (typeof record.name !== 'string' || !record.name.trim()) {
      return { token, user: null }
    }

    return {
      token,
      user: {
        ...(typeof record.id === 'string' || typeof record.id === 'number'
          ? { id: record.id }
          : {}),
        name: record.name.trim(),
        ...(typeof record.email === 'string' && record.email.trim()
          ? { email: record.email.trim() }
          : {}),
        ...(typeof record.avatarUrl === 'string' && record.avatarUrl.trim()
          ? { avatarUrl: record.avatarUrl }
          : {}),
      },
    }
  } catch {
    return null
  }
}

function parseUserFromMePayload(
  data: MeApiResponse,
  fallbackUser: AuthUser | null,
): AuthUser | null {
  const rawUser = data.user ?? data
  const resolvedName =
    typeof rawUser.name === 'string' && rawUser.name.trim()
      ? rawUser.name.trim()
      : typeof rawUser.email === 'string' && rawUser.email.trim()
        ? rawUser.email.split('@')[0]
        : fallbackUser?.name ?? ''

  if (!resolvedName) return null

  const resolvedId = rawUser.id ?? rawUser._id ?? fallbackUser?.id
  const resolvedEmail =
    typeof rawUser.email === 'string' && rawUser.email.trim()
      ? rawUser.email.trim()
      : fallbackUser?.email
  const resolvedAvatar =
    typeof rawUser.avatarUrl === 'string' && rawUser.avatarUrl.trim()
      ? rawUser.avatarUrl
      : fallbackUser?.avatarUrl

  return {
    ...(resolvedId !== undefined ? { id: resolvedId } : {}),
    name: resolvedName,
    ...(resolvedEmail ? { email: resolvedEmail } : {}),
    ...(resolvedAvatar ? { avatarUrl: resolvedAvatar } : {}),
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(readStoredSession)
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    const initial = readStoredSession()
    return Boolean(initial?.token)
  })

  const signIn = useCallback((token: string, user: AuthUser) => {
    const name = user.name.trim()
    if (!token.trim() || !name) {
      throw new Error('Для входу потрібні токен та ім’я користувача')
    }

    const normalizedUser: AuthUser = {
      ...(user.id !== undefined ? { id: user.id } : {}),
      name,
      ...(user.email ? { email: user.email } : {}),
      ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
    }

    const nextSession: AuthSession = {
      token,
      user: normalizedUser,
    }

    localStorage.setItem(AUTH_TOKEN_KEY, token)
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(normalizedUser))
    setSession(nextSession)
    setIsLoading(false)
  }, [])

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(AUTH_TOKEN_KEY)
      localStorage.removeItem(AUTH_USER_KEY)
    } catch {
      // End the in-memory session even when browser storage is unavailable.
    } finally {
      setSession(null)
      setIsLoading(false)
    }
  }, [])

  // Перевірка збереженого токена при завантаженні / оновленні сторінки
  useEffect(() => {
    const stored = readStoredSession()
    if (!stored?.token) {
      setIsLoading(false)
      return
    }

    const controller = new AbortController()

    async function verifySession() {
      try {
        const response = await fetch('/api/auth/me', {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${stored!.token}`,
          },
          signal: controller.signal,
        })

        if (response.status === 401 || response.status === 403) {
          logout()
          return
        }

        if (!response.ok) {
          // Наприклад, сервер повернув 500 або 404 — не тримаємо непідтверджену сесію
          logout()
          return
        }

        const contentType = response.headers.get('content-type') ?? ''
        if (!contentType.includes('application/json')) {
          logout()
          return
        }

        const data: MeApiResponse = await response.json()
        const verifiedUser = parseUserFromMePayload(data, stored!.user)

        if (!verifiedUser) {
          logout()
          return
        }

        localStorage.setItem(AUTH_USER_KEY, JSON.stringify(verifiedUser))
        setSession({ token: stored!.token, user: verifiedUser })
      } catch (err) {
        if ((err as Error).name === 'AbortError') return
        // Якщо API недоступний при перезавантаженні — очищаємо сесію або лишаємо лише валідну
        logout()
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    void verifySession()

    return () => {
      controller.abort()
    }
  }, [logout])

  useEffect(() => {
    const syncSession = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === AUTH_TOKEN_KEY ||
        event.key === AUTH_USER_KEY
      ) {
        setSession(readStoredSession())
      }
    }

    window.addEventListener('storage', syncSession)
    return () => window.removeEventListener('storage', syncSession)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      token: session?.token ?? null,
      user: session?.user ?? null,
      isAuthenticated: session !== null,
      isLoading,
      signIn,
      logout,
    }),
    [session, isLoading, signIn, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth має використовуватися всередині AuthProvider')
  }
  return context
}