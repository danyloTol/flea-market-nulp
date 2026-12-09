export const THEME_STORAGE_KEY = 'fmn:theme'

export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system'
}

export function readStoredTheme(
  storage?: Pick<Storage, 'getItem'> | null,
): ThemePreference {
  const targetStorage =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null
  if (!targetStorage) return 'light'

  try {
    const stored = targetStorage.getItem(THEME_STORAGE_KEY)
    return isThemePreference(stored) ? stored : 'light'
  } catch {
    return 'light'
  }
}

export function getSystemDarkPreference(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === 'system') {
    return systemPrefersDark ? 'dark' : 'light'
  }
  return preference
}

export function applyThemeToDocument(
  resolvedTheme: ResolvedTheme,
  rootElement?: Pick<HTMLElement, 'classList' | 'style'> | null,
): void {
  const root =
    rootElement !== undefined
      ? rootElement
      : typeof document !== 'undefined'
        ? document.documentElement
        : null
  if (!root) return
  root.classList.toggle('dark', resolvedTheme === 'dark')
  root.style.colorScheme = resolvedTheme
}
