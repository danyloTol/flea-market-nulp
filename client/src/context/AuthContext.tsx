import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

export type UserRole = 'USER' | 'MODERATOR'

/** Key shared with the future login implementation. */
export const AUTH_TOKEN_KEY = 'token'
const AUTH_USER_KEY = 'fmn:auth-user'

export type AuthUser = {
  id?: string
  name: string
  avatarUrl?: string
  role?: UserRole
}

type AuthSession = {
  token: string
  user: AuthUser | null
}

type AuthContextValue = {
  token: string | null
  user: AuthUser | null
  isAuthenticated: boolean
  signIn: (token: string, user: AuthUser) => void
  logout: () => void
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
    try { parsed = JSON.parse(storedUser) } catch { return { token, user: null } }
    if (!parsed || typeof parsed !== 'object') return { token, user: null }

    const record = parsed as Record<string, unknown>
    if (typeof record.name !== 'string' || !record.name.trim()) return { token, user: null }

    const role: UserRole | undefined = record.role === 'MODERATOR' || record.role === 'USER' ? record.role : undefined

    return {
      token,
      user: {
        ...(typeof record.id === 'string' && record.id ? { id: record.id } : {}),
      name: record.name.trim(),
      ...(typeof record.avatarUrl === 'string' && record.avatarUrl.trim()
        ? { avatarUrl: record.avatarUrl }
        : {}),
      ...(role ? { role } : {}),
    },
  }
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(readStoredSession)

  const signIn = useCallback((token: string, user: AuthUser) => {
    const name = user.name.trim()
    if (!token.trim() || !name) {
      throw new Error('Для входу потрібні токен та ім’я користувача')
    }

    const nextSession: AuthSession = {
      token,
      user: {
        ...(user.id ? { id: user.id } : {}),
        name,
        ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
        ...(user.role ? { role: user.role } : {}),
      },
    }

    localStorage.setItem(AUTH_TOKEN_KEY, token)
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(nextSession.user))
    setSession(nextSession)
  }, [])

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(AUTH_TOKEN_KEY)
      localStorage.removeItem(AUTH_USER_KEY)
    } catch {
      // End the in-memory session even when browser storage is unavailable.
    } finally {
      setSession(null)
    }
  }, [])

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
      signIn,
      logout,
    }),
    [session, signIn, logout],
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
