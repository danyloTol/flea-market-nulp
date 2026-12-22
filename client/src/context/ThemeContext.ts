import { createContext, useContext } from 'react'
import type { ResolvedTheme, ThemePreference } from '../utils/theme'

export type { ResolvedTheme, ThemePreference }

export type ThemeContextValue = {
  theme: ThemePreference
  resolvedTheme: ResolvedTheme
  isDark: boolean
  setTheme: (theme: ThemePreference) => void
  toggleTheme: () => void
}

export const ThemeContext = createContext<ThemeContextValue | undefined>(undefined)

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme має використовуватися всередині ThemeProvider')
  }
  return context
}
