import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import Navbar from './components/layout/Navbar'
import Footer from './components/layout/Footer'
import HomePage from './pages/HomePage'
import AuthPage from './pages/AuthPage'
import CreateListingPage from './pages/CreateListingPage'
import ProductDetailPage from './pages/ProductDetailPage'
import ProfilePage from './pages/ProfilePage'
import AuthPage from './pages/AuthPage'
import CreateListingPage from './pages/CreateListingPage'

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-gray-50 text-gray-900">
          <Navbar />
          <main className="w-full flex-1">
            <Routes>
              {/* Головна сторінка з каталогом та фільтрами */}
              <Route path="/" element={<HomePage />} />
              <Route path="/catalog" element={<HomePage />} />
              {/* Деталі товару */}
              <Route path="/product/:id" element={<ProductDetailPage />} />
              <Route path="/login" element={<AuthPage />} />
              <Route path="/create" element={<CreateListingPage />} />
              {/* Профіль користувача */}
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/login" element={<AuthPage />} />
              <Route path="/create" element={<CreateListingPage />} />
              {/* Всі інші неіснуючі адреси */}
              <Route
                path="*"
                element={
                  <div className="p-6 text-center">
                    <h1 className="text-2xl font-bold">404 - Сторінку не знайдено</h1>
                  </div>
                }
              />
            </Routes>
          </main>
          <Footer />
        </div>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
