import { createContext, useContext } from 'react'

export type UserRole = 'USER' | 'MODERATOR'

export type AuthUser = {
  id?: string
  name: string
  avatarUrl?: string | null
  role?: UserRole
}

export type AuthSession = {
  token: string
  user: AuthUser | null
}

export type AuthContextValue = {
  token: string | null
  user: AuthUser | null
  isAuthenticated: boolean
  signIn: (token: string, user: AuthUser) => void
  logout: () => Promise<void>
  forgetSession: () => void
  updateUser: (user: AuthUser) => void
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth має використовуватися всередині AuthProvider')
  }
  return context
}
