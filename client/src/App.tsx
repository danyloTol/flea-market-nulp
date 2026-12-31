import { useLayoutEffect, useRef } from 'react'
import { BrowserRouter, Route, Routes, Link, useLocation, useNavigationType } from 'react-router-dom'
import { AuthProvider } from './context/AuthProvider'
import { ThemeProvider } from './context/ThemeProvider'
import Navbar from './components/layout/Navbar'
import Footer from './components/layout/Footer'
import HomePage from './pages/HomePage'
import CatalogPage from './pages/CatalogPage'
import FavoritesPage from './pages/FavoritesPage'
import AuthPage from './pages/AuthPage'
import RecoveryPage from './pages/RecoveryPage'
import CreateListingPage from './pages/CreateListingPage'
import EditListingPage from './pages/EditListingPage'
import ProductDetailPage from './pages/ProductDetailPage'
import SellerPage from './pages/SellerPage'
import ProfilePage from './pages/ProfilePage'
import ModerationPage from './pages/ModerationPage'

function App() {
  return (
    <BrowserRouter>
      <RouteEffects />
      <ThemeProvider>
        <AuthProvider>
          <div className="flex min-h-screen flex-col bg-gray-50 text-gray-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
            <Navbar />
            <main className="w-full flex-1">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/catalog" element={<CatalogPage />} />
                <Route path="/favorites" element={<FavoritesPage />} />
                <Route path="/product/:id" element={<ProductDetailPage />} />
                <Route path="/product/:id/edit" element={<EditListingPage />} />
                <Route path="/login" element={<AuthPage />} />
                <Route path="/forgot-password" element={<RecoveryPage key="request" />} />
                <Route path="/reset-password" element={<RecoveryPage key="reset" reset />} />
                <Route path="/create" element={<CreateListingPage />} />
                <Route path="/users/:id" element={<SellerPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/moderation" element={<ModerationPage />} />
                <Route
                  path="*"
                  element={
                    <div className="mx-auto my-16 max-w-lg space-y-6 rounded-3xl bg-white p-10 text-center dark:bg-slate-900">
                      <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">404 - Сторінку не знайдено</h1>
                      <p>Перевір адресу або знайди потрібну річ у каталозі.</p>
                      <Link className="inline-block rounded-xl bg-blue-700 px-5 py-3 text-white" to="/catalog">До каталогу</Link>
                    </div>
                  }
                />
              </Routes>
            </main>
            <Footer />
          </div>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  )
}

export default App

const titles: Record<string, string> = {
  catalog: 'Каталог', users: 'Продавець', product: 'Оголошення', profile: 'Профіль',
  favorites: 'Обране', login: 'Вхід', create: 'Нове оголошення', moderation: 'Модерація',
  'forgot-password': 'Відновлення пароля', 'reset-password': 'Новий пароль',
}
const positions = new Map<string, number>()

function RouteEffects() {
  const { pathname, search, state } = useLocation()
  const action = useNavigationType()
  const previous = useRef(pathname)
  useLayoutEffect(() => {
    const changed = previous.current !== pathname
    previous.current = pathname
    const key = pathname + search
    const title = titles[pathname.split('/')[1]]
    document.title = title ? title + ' · FleaMarket NULP' : 'FleaMarket NULP'
    const restore = action === 'POP' || state?.restoreScroll
    const target = restore ? positions.get(key) ?? 0 : 0
    let y = target
    const remember = () => { y = window.scrollY }
    const observer = new ResizeObserver(() => {
      if (document.documentElement.scrollHeight - window.innerHeight >= target) {
        window.scrollTo(0, target)
        observer.disconnect()
      }
    })
    if (target) observer.observe(document.body)
    else if (changed || restore || search.includes('page=')) window.scrollTo(0, 0)
    const stop = () => observer.disconnect()
    const timer = window.setTimeout(stop, 5000)
    window.addEventListener('wheel', stop)
    window.addEventListener('touchstart', stop)
    window.addEventListener('scroll', remember)
    remember()
    return () => {
      stop()
      window.clearTimeout(timer)
      window.removeEventListener('wheel', stop)
      window.removeEventListener('touchstart', stop)
      window.removeEventListener('scroll', remember)
      if (positions.size >= 80) positions.delete(positions.keys().next().value ?? '')
      positions.set(key, y)
    }
  }, [pathname, search, action, state])
  return null
}
