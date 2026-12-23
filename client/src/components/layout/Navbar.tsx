import { useEffect, useId, useState, type FormEvent } from 'react'
import { GraduationCap, Heart, LogOut, Menu, Moon, Plus, Search, Sun, UserRound, X } from 'lucide-react'
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth, type AuthUser } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'

export type NavbarUser = AuthUser

type SearchFormProps = {
  onNavigate?: () => void
  className?: string
}

const navigation = [
  { label: 'Головна', to: '/' },
  { label: 'Каталог', to: '/catalog' },
] as const

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#244393] focus-visible:ring-offset-2 dark:focus-visible:ring-blue-400 dark:focus-visible:ring-offset-slate-900'

function SearchForm({ onNavigate, className = '' }: SearchFormProps) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [searchParams] = useSearchParams()
  const urlQuery = searchParams.get('q') ?? ''
  const [draft, setDraft] = useState({ urlQuery, value: urlQuery })
  if (draft.urlQuery !== urlQuery) {
    setDraft({ urlQuery, value: urlQuery })
  }
  const query = draft.value

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = query.trim()
    const next = new URLSearchParams(
      pathname === '/' || pathname === '/catalog' ? searchParams : undefined,
    )
    if (value) next.set('q', value)
    else next.delete('q')
    next.delete('page')
    const params = next.toString()
    navigate(params ? `/catalog?${params}` : '/catalog')
    onNavigate?.()
  }

  return (
    <form
      role="search"
      aria-label="Пошук оголошень"
      onSubmit={handleSubmit}
      className={`flex min-w-0 items-center gap-2 rounded-lg bg-slate-50 px-3 py-2.5 ring-1 ring-inset ring-slate-100 transition-colors focus-within:bg-white focus-within:ring-[#244393] dark:bg-slate-800 dark:ring-slate-700 dark:focus-within:bg-slate-800/90 dark:focus-within:ring-blue-400 ${className}`}
    >
      <Search aria-hidden="true" className="size-[18px] shrink-0 text-slate-400 dark:text-slate-500" />
      <input
        aria-label="Пошук оголошень"
        name="q"
        type="search"
        value={query}
        onChange={(event) => setDraft({ urlQuery, value: event.target.value })}
        placeholder="Пошук оголошень..."
        className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-400"
      />
      <button
        type="submit"
        className={`shrink-0 rounded-md text-xs font-medium text-[#244393] hover:underline dark:text-blue-400 ${focusRing}`}
        aria-label="Знайти оголошення"
      >
        Знайти
      </button>
    </form>
  )
}

function AccountLink({
  user,
  onNavigate,
  className = '',
}: {
  user: AuthUser | null
  onNavigate?: () => void
  className?: string
}) {
  return (
    <Link
      to={user ? '/profile' : '/login'}
      onClick={onNavigate}
      className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 ${focusRing} ${className}`}
    >
      {user?.avatarUrl ? (
        <img
          src={user.avatarUrl}
          alt=""
          className="size-6 shrink-0 rounded-full object-cover"
        />
      ) : user ? (
        <span
          aria-hidden="true"
          className="flex size-6 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-[#244393] dark:bg-slate-700 dark:text-blue-400"
        >
          {user.name.trim().charAt(0).toUpperCase() || '?'}
        </span>
      ) : (
        <UserRound aria-hidden="true" className="size-4" />
      )}
      <span className="max-w-24 truncate">{user ? user.name : 'Увійти'}</span>
    </Link>
  )
}

function LogoutButton({
  onClick,
  className = '',
}: {
  onClick: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-red-900/60 dark:hover:bg-red-950/50 dark:hover:text-red-300 ${focusRing} ${className}`}
    >
      <LogOut aria-hidden="true" className="size-4" />
      Вийти
    </button>
  )
}

function ThemeToggleButton({ className = '' }: { className?: string }) {
  const { isDark, toggleTheme } = useTheme()

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-pressed={isDark}
      aria-label={isDark ? 'Увімкнути світлу тему' : 'Увімкнути темну тему'}
      title={isDark ? 'Світла тема' : 'Темна тема'}
      className={`inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 hover:text-[#244393] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-blue-400 ${focusRing} ${className}`}
    >
      {isDark ? (
        <Sun aria-hidden="true" className="size-4" />
      ) : (
        <Moon aria-hidden="true" className="size-4" />
      )}
    </button>
  )
}

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuId = useId()
  const navItems =
  user?.role === 'MODERATOR'
    ? [...navigation, { label: 'Модерація', to: '/moderation' as const }]
    : navigation

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [])

  const closeMenu = () => setMenuOpen(false)
  const handleLogout = async () => {
    try {
      await logout()
    } catch {
      window.alert('Не вдалося вийти з акаунта. Перевірте з’єднання та повторіть спробу.')
      return
    }
    closeMenu()
    navigate('/', { replace: true })
  }

  return (
    <header className="sticky top-0 z-50 w-full shrink-0 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
      <div className="mx-auto flex min-h-16 w-full max-w-7xl items-center gap-3 px-4 sm:px-6 lg:gap-5 lg:px-8">
        <Link
          to="/"
          onClick={closeMenu}
          aria-label="FleaMarket NULP — на головну"
          className={`inline-flex shrink-0 items-center gap-2 rounded-lg ${focusRing}`}
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#244393] text-white dark:bg-blue-600">
            <GraduationCap aria-hidden="true" className="size-5" strokeWidth={1.8} />
          </span>
          <span className="whitespace-nowrap text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-base">
              FleaMarket <span className="hidden text-[#244393] min-[380px]:inline dark:text-blue-400">NULP</span>
          </span>
        </Link>

        <nav aria-label="Основна навігація" className="ml-2 hidden items-center gap-1 xl:flex">
          {navItems.map(({ label, to }) => (
            <Link
              key={to}
              to={to}
              className={`rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-[#244393] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-400 ${focusRing}`}
            >
              {label}
            </Link>
          ))}
        </nav>

        <SearchForm className="ml-auto hidden max-w-xl flex-1 md:flex" />

        <div className="ml-auto flex shrink-0 items-center gap-2 md:ml-0">
          <ThemeToggleButton />
          <NavLink to="/favorites" onClick={closeMenu} aria-label="Обране" title="Обране"
            className={`group inline-flex size-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:text-red-500 aria-[current=page]:text-red-500 dark:border-slate-700 dark:text-slate-200 ${focusRing}`}>
            <Heart aria-hidden="true" className="size-5 group-aria-[current=page]:fill-current" />
          </NavLink>
          <Link
            to="/create"
            onClick={closeMenu}
            className={`hidden min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#244393] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1c3474] dark:bg-blue-600 dark:hover:bg-blue-500 sm:inline-flex ${focusRing}`}
          >
            <Plus aria-hidden="true" className="size-4" />
            Подати оголошення
          </Link>
          <div className="hidden items-center gap-2 lg:flex">
            <AccountLink user={user} />
            {user && <LogoutButton onClick={handleLogout} />}
          </div>
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            aria-label={menuOpen ? 'Закрити меню' : 'Відкрити меню'}
            onClick={() => setMenuOpen((open) => !open)}
            className={`inline-flex size-10 items-center justify-center rounded-lg border border-slate-200 text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800 xl:hidden ${focusRing}`}
          >
            {menuOpen ? (
              <X aria-hidden="true" className="size-5" />
            ) : (
              <Menu aria-hidden="true" className="size-5" />
            )}
          </button>
        </div>
      </div>

      <nav
        id={menuId}
        aria-label="Мобільна навігація"
        className={`${menuOpen ? 'block' : 'hidden'} border-t border-slate-100 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:px-6 xl:hidden`}
      >
        <div className="mx-auto flex max-w-7xl flex-col gap-2">
          <SearchForm className="mb-2 md:hidden" onNavigate={closeMenu} />
          {navItems.map(({ label, to }) => (
            <Link
              key={to}
              to={to}
              onClick={closeMenu}
              className={`rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-[#244393] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-400 ${focusRing}`}
            >
              {label}
            </Link>
          ))}
          <Link
            to="/create"
            onClick={closeMenu}
            className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#244393] px-4 text-sm font-semibold text-white hover:bg-[#1c3474] dark:bg-blue-600 dark:hover:bg-blue-500 sm:hidden ${focusRing}`}
          >
            <Plus aria-hidden="true" className="size-4" />
            Подати оголошення
          </Link>
          <AccountLink user={user} onNavigate={closeMenu} className="mt-1 w-full justify-start lg:hidden" />
          {user && <LogoutButton onClick={handleLogout} className="w-full lg:hidden" />}
        </div>
      </nav>
    </header>
  )
}
