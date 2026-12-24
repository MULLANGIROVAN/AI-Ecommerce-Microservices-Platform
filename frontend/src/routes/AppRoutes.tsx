import { lazy, Suspense } from 'react'
import { Routes, Route, Link } from 'react-router-dom'
import { Truck } from 'lucide-react'
import { Navbar } from '@/components/layout/Navbar'
import { Footer } from '@/components/layout/Footer'
import { ProtectedRoute, GuestRoute } from '@/components/common/ProtectedRoute'
import { HomePage } from '@/pages/HomePage'
import { LoginPage } from '@/pages/LoginPage'
import { RegisterPage } from '@/pages/RegisterPage'
import { ProductsPage } from '@/pages/ProductsPage'
import { ProductDetailsPage } from '@/pages/ProductDetailsPage'
import { CartPage } from '@/pages/CartPage'
import { CheckoutPage } from '@/pages/CheckoutPage'
import { OrdersPage } from '@/pages/OrdersPage'
import { OrderDetailPage } from '@/pages/OrderDetailPage'
import { NotificationsPage } from '@/pages/NotificationsPage'
import { ProfilePage } from '@/pages/ProfilePage'
// Admin dashboard is code-split — it's a heavy, role-gated section most
// visitors never load.
const AdminPage = lazy(() => import('@/pages/AdminPage').then((m) => ({ default: m.AdminPage })))
import { NotFoundPage } from '@/pages/NotFoundPage'
import { ErrorBoundary } from '@/components/common/ErrorBoundary'

export function AppRoutes() {
  return (
    <div className="flex min-h-screen flex-col">
      {/* Announcement bar */}
      <div className="bg-ink-950 text-center text-xs font-medium text-ink-300">
        <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-4 py-2">
          <Truck className="h-3.5 w-3.5 text-brand-400" />
          <span>Free shipping on orders over ₹999</span>
          <span className="hidden text-ink-600 sm:inline">•</span>
          <span className="hidden sm:inline">Cash on Delivery available</span>
          <span className="hidden text-ink-600 md:inline">•</span>
          <Link to="/products" className="hidden text-brand-300 underline-offset-2 hover:underline md:inline">
            Shop now
          </Link>
        </div>
      </div>
      <Navbar />
      <main className="flex-1">
        <ErrorBoundary>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
          <Route path="/register" element={<GuestRoute><RegisterPage /></GuestRoute>} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/products/:id" element={<ProductDetailsPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route
            path="/checkout"
            element={<ProtectedRoute><CheckoutPage /></ProtectedRoute>}
          />
          <Route
            path="/orders"
            element={<ProtectedRoute><OrdersPage /></ProtectedRoute>}
          />
          <Route
            path="/orders/:id"
            element={<ProtectedRoute><OrderDetailPage /></ProtectedRoute>}
          />
          <Route
            path="/notifications"
            element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>}
          />
          <Route
            path="/profile"
            element={<ProtectedRoute><ProfilePage /></ProtectedRoute>}
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute role="ADMIN">
                <Suspense fallback={null}>
                  <AdminPage />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </ErrorBoundary>
      </main>
      <Footer />
    </div>
  )
}
