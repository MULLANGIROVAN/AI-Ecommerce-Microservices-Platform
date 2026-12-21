import { useState } from 'react'
import {
  LayoutDashboard, Package, Warehouse, ShoppingCart, CreditCard, Users, ShieldAlert,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { AdminOverview } from '@/components/admin/AdminOverview'
import { AdminProducts } from '@/components/admin/AdminProducts'
import { AdminInventory } from '@/components/admin/AdminInventory'
import { AdminOrders } from '@/components/admin/AdminOrders'
import { AdminPayments } from '@/components/admin/AdminPayments'
import { AdminUnsupported } from '@/components/admin/AdminUnsupported'
import { cn } from '@/lib/utils'

type AdminTab = 'overview' | 'products' | 'inventory' | 'orders' | 'payments' | 'users'

const TABS: { id: AdminTab; label: string; icon: typeof Package }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'inventory', label: 'Inventory', icon: Warehouse },
  { id: 'orders', label: 'Orders', icon: ShoppingCart },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'users', label: 'Users', icon: Users },
]

export function AdminPage() {
  const { user } = useAuth()
  const [tab, setTab] = useState<AdminTab>('overview')

  // UX gate only — ProtectedRoute already redirects non-admins and every
  // backend call re-checks the JWT role independently.
  if (user?.role !== 'ADMIN') {
    return (
      <div className="mx-auto max-w-7xl px-4 py-24 text-center">
        <ShieldAlert className="mx-auto h-16 w-16 text-ink-300" />
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Admin access required</h1>
        <p className="mt-2 text-sm text-ink-500">
          This area is restricted to ADMIN accounts.
        </p>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-ink-900">Admin dashboard</h1>
        <p className="mt-1 text-sm text-ink-500">Platform overview and management</p>
      </div>

      <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
        {/* Sidebar */}
        <nav className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                'flex items-center gap-2.5 whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-medium transition-colors',
                tab === id
                  ? 'bg-ink-900 text-white'
                  : 'text-ink-600 hover:bg-ink-100',
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </nav>

        <div className="min-w-0">
          {tab === 'overview' && <AdminOverview />}
          {tab === 'products' && <AdminProducts />}
          {tab === 'inventory' && <AdminInventory />}
          {tab === 'orders' && <AdminOrders />}
          {tab === 'payments' && <AdminPayments />}
          {tab === 'users' && (
            <AdminUnsupported
              title="User management"
              detail="The user service has no admin user-listing endpoint — profiles are readable only by owner or per-ID (admin sees private fields of a known ID). No enumeration, deletion, or role-change APIs exist."
            />
          )}
        </div>
      </div>
    </div>
  )
}
