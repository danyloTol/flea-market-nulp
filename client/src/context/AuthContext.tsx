import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { getCurrentProfile, ProfileApiError } from '../api/profile'

/** Key shared with the future login implementation. */
export const AUTH_TOKEN_KEY = 'token'
const AUTH_USER_KEY = 'fmn:auth-user'

export type AuthUser = {
  name: string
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
  restoreError: string | null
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

    return {
      token,
      user: {
        name: record.name.trim(),
        ...(typeof record.avatarUrl === 'string' && record.avatarUrl.trim()
          ? { avatarUrl: record.avatarUrl }
          : {}),
      },
    }
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [storedSession, setStoredSession] = useState(readStoredSession)
  const [session, setSession] = useState<AuthSession | null>(null)
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const verification = useRef<AbortController | null>(null)

  const signIn = useCallback((token: string, user: AuthUser) => {
    const name = user.name.trim()
    if (!token.trim() || !name) {
      throw new Error('Для входу потрібні токен та ім’я користувача')
    }

    const nextSession: AuthSession = {
      token,
      user: { name, ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}) },
    }

    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(nextSession.user))
    localStorage.setItem(AUTH_TOKEN_KEY, token)
    verification.current?.abort()
    setStoredSession(null)
    setRestoreError(null)
    setSession(nextSession)
  }, [])

  const logout = useCallback(() => {
    verification.current?.abort()
    setStoredSession(null)
    setRestoreError(null)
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
    if (!storedSession) return
    const { token, user } = storedSession
    const controller = new AbortController()
    verification.current = controller

    async function verifySession() {
      try {
        const profile = await getCurrentProfile(token, controller.signal)
        if (controller.signal.aborted) return
        const verifiedUser = { ...user, name: profile.name }
        setSession({ token, user: verifiedUser })
      } catch (error) {
        if (controller.signal.aborted) return
        if (error instanceof ProfileApiError && [401, 403, 404].includes(error.status)) {
          logout()
          return
        }
        setRestoreError('Не вдалося перевірити сесію. Спробуйте увійти ще раз.')
      } finally {
        if (!controller.signal.aborted) setStoredSession(null)
      }
    }

    void verifySession()
    return () => controller.abort()
  }, [storedSession, logout])

  useEffect(() => {
    const syncSession = (event: StorageEvent) => {
      if (event.key !== null && event.key !== AUTH_TOKEN_KEY) return
      verification.current?.abort()
      setSession(null)
      setRestoreError(null)
      setStoredSession(readStoredSession())
    }

    window.addEventListener('storage', syncSession)
    return () => window.removeEventListener('storage', syncSession)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      token: session?.token ?? null,
      user: session?.user ?? null,
      isAuthenticated: session !== null,
      isLoading: storedSession !== null,
      restoreError,
      signIn,
      logout,
    }),
    [session, storedSession, restoreError, signIn, logout],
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
