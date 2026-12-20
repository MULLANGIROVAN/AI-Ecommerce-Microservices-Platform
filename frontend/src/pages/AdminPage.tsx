import { useState } from 'react'
import { LayoutDashboard, Package, ShoppingCart, Users, Search, Sparkles } from 'lucide-react'
import { MOCK_PRODUCTS } from '@/data/mock'
import { formatPrice } from '@/utils/format'
import { useAuth } from '@/context/AuthContext'
import { SectionHeading } from '@/components/common/SectionHeading'
import { cn } from '@/lib/utils'

// Phase 1 placeholder — real admin data comes from the admin-gated
// endpoints (GET /api/orders, product CRUD) once auth is connected.
const STATS = [
  { label: 'Total products', value: '8', icon: Package, trend: 'mock catalog' },
  { label: 'Orders today', value: '—', icon: ShoppingCart, trend: 'awaiting API' },
  { label: 'Registered users', value: '—', icon: Users, trend: 'awaiting API' },
  { label: 'Search index', value: '—', icon: Search, trend: 'ES offline' },
]

export function AdminPage() {
  const { isAuthenticated } = useAuth()
  const [tab, setTab] = useState<'overview' | 'products'>('overview')

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-24 text-center">
        <LayoutDashboard className="mx-auto h-16 w-16 text-ink-300" />
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Admin access required</h1>
        <p className="mt-2 text-sm text-ink-500">Sign in with an ADMIN account to manage the platform.</p>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <SectionHeading title="Admin dashboard" subtitle="Platform overview and management" />

      <div className="mb-8 flex gap-2">
        {(['overview', 'products'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              'rounded-lg px-4 py-2 text-sm font-medium capitalize transition-colors',
              tab === t ? 'bg-ink-900 text-white' : 'bg-white text-ink-600 hover:bg-ink-100 border border-ink-200',
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STATS.map(({ label, value, icon: Icon, trend }) => (
            <div key={label} className="rounded-xl border border-ink-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-ink-500">{label}</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><Icon className="h-4 w-4" /></span>
              </div>
              <p className="mt-3 text-2xl font-bold text-ink-900">{value}</p>
              <p className="mt-1 text-xs text-ink-400">{trend}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'products' && (
        <div className="overflow-hidden rounded-xl border border-ink-200 bg-white">
          <table className="w-full text-sm">
            <thead className="border-b border-ink-200 bg-ink-50 text-left text-xs font-semibold uppercase tracking-wider text-ink-500">
              <tr>
                <th className="px-5 py-3">Product</th>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3">Price</th>
                <th className="px-5 py-3">Stock</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {MOCK_PRODUCTS.map((p) => (
                <tr key={p.id} className="hover:bg-ink-50">
                  <td className="px-5 py-3 font-medium text-ink-900">{p.name}</td>
                  <td className="px-5 py-3 text-ink-500">{p.category}</td>
                  <td className="px-5 py-3 font-medium">{formatPrice(p.price)}</td>
                  <td className="px-5 py-3">
                    <span className={cn('font-medium', p.stockQuantity === 0 ? 'text-red-600' : p.stockQuantity < 10 ? 'text-amber-600' : 'text-brand-700')}>
                      {p.stockQuantity}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', p.stockQuantity > 0 ? 'bg-brand-100 text-brand-800' : 'bg-red-100 text-red-800')}>
                      {p.stockQuantity > 0 ? 'Active' : 'Out of stock'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-6 flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">
        <Sparkles className="h-4 w-4" />
        Phase 1 — real admin APIs (orders, product CRUD, stock) connect in Phase 2/3 behind the ADMIN role.
      </div>
    </div>
  )
}
