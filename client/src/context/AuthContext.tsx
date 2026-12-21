import { forgetSession, logoutSession, refreshAccess, startSession } from '../api/session'
import { getCurrentProfile } from '../api/profile'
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
  logout: () => Promise<void>
  forgetSession: () => void
  updateUser: (user: AuthUser) => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null)
  const [pending, setPending] = useState(true)
  const [failed, setFailed] = useState(false)

  const signIn = useCallback((token: string, user: AuthUser, notify = true) => {
    startSession(token, () => setSession(null), notify)
    setSession({ token, user })
    setFailed(false)
  }, [])

  const updateUser = useCallback((user: AuthUser) => {
    setSession(current => current && current.user?.id === user.id ? { ...current, user } : current)
  }, [])

  useEffect(() => {
    try {
      localStorage.removeItem('token')
      localStorage.removeItem('fmn:auth-user')
    } catch { /* Browser storage is optional. */ }

    const controller = new AbortController()
    const { signal } = controller
    async function restore() {
      try {
        const token = await refreshAccess()
        if (!token || signal.aborted) return
        const profile = await getCurrentProfile(token, AbortSignal.any([signal, AbortSignal.timeout(15000)]))
        if (!signal.aborted) signIn(token, { id: profile.id, name: profile.name, role: profile.role }, false)
      } catch {
        if (!signal.aborted) setFailed(true)
      } finally {
        if (!signal.aborted) setPending(false)
      }
    }
    void restore()
    return () => controller.abort()
  }, [signIn])

  const value = useMemo<AuthContextValue>(() => ({
    token: session?.token ?? null,
    user: session?.user ?? null,
    isAuthenticated: session !== null,
    signIn, updateUser, forgetSession, logout: logoutSession,
  }), [session, signIn, updateUser])

  if (pending) return <p role="status" className="p-6 text-center">Перевіряємо сесію…</p>
  return <AuthContext.Provider value={value}>
    {failed && <div role="alert" className="bg-amber-100 p-3 text-center text-amber-950">
      Не вдалося відновити сесію.{' '}
      <button className="underline" onClick={() => window.location.reload()}>Спробувати ще раз</button>
    </div>}
    {children}
  </AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth має використовуватися всередині AuthProvider')
  }
  return context
}
