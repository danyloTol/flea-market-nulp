import { BrowserRouter, Route, Routes } from 'react-router-dom'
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
                    <div className="p-6 text-center">
                      <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">404 - Сторінку не знайдено</h1>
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
