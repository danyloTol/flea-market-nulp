import { AuthContext, type AuthContextValue, type AuthSession, type AuthUser } from './AuthContext'
import { forgetSession, logoutSession, refreshAccess, startSession } from '../api/session'
import { getCurrentProfile } from '../api/profile'
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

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
        if (!signal.aborted) signIn(token, { id: profile.id, name: profile.name, role: profile.role, avatarUrl: profile.avatarUrl }, false)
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
