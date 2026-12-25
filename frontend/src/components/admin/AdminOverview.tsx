import { useEffect, useState } from 'react'
import { Package, ShoppingCart, Wallet, PackageX } from 'lucide-react'
import { getProducts } from '@/services/products'
import { getAllOrders } from '@/services/admin'
import { Loading } from '@/components/common/Loading'
import { ErrorState } from '@/components/common/ErrorState'
import { formatPrice, formatDate } from '@/utils/format'
import type { Order } from '@/types'

// Mirrors AdminInventory's threshold so the dashboard and the inventory
// tab agree on what "low" means.
const LOW_STOCK_THRESHOLD = 10

interface Stats {
  totalProducts: number | null
  outOfStock: number | null
  lowStock: number | null
  totalOrders: number | null
  orderValue: number | null // sum of non-cancelled order totals (all fetched orders)
  statusCounts: Record<string, number>
  recentOrders: Order[]
}

const EMPTY: Stats = {
  totalProducts: null,
  outOfStock: null,
  lowStock: null,
  totalOrders: null,
  orderValue: null,
  statusCounts: {},
  recentOrders: [],
}

export function AdminOverview() {
  const [stats, setStats] = useState<Stats>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = () => {
    setLoading(true)
    setError(null)
    // Fetch a bounded window of orders (newest first) — enough for dashboard
    // counts at current scale; labelled honestly in the UI.
    Promise.all([
      getProducts({ page: 0, size: 100, sort: 'id,asc' }),
      getAllOrders(0, 100, 'createdAt,desc'),
    ])
      .then(([products, orders]) => {
        const counts: Record<string, number> = {}
        let value = 0
        for (const o of orders.content) {
          counts[o.status] = (counts[o.status] ?? 0) + 1
          if (o.status !== 'CANCELLED') value += Number(o.totalAmount)
        }
        setStats({
          totalProducts: products.totalElements,
          outOfStock: products.content.filter((p) => p.stockQuantity <= 0).length,
          lowStock: products.content.filter(
            (p) => p.stockQuantity > 0 && p.stockQuantity < LOW_STOCK_THRESHOLD,
          ).length,
          totalOrders: orders.totalElements,
          orderValue: value,
          statusCounts: counts,
          recentOrders: orders.content.slice(0, 5),
        })
      })
      .catch(() => setError('Could not load dashboard metrics.'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  if (loading) return <Loading label="Loading dashboard…" />
  if (error) return <ErrorState message={error} onRetry={load} />

  const cards = [
    { label: 'Total products', value: stats.totalProducts ?? '—', icon: Package, sub: `${stats.outOfStock ?? 0} out of stock · ${stats.lowStock ?? 0} low stock` },
    { label: 'Total orders', value: stats.totalOrders ?? '—', icon: ShoppingCart, sub: `${stats.statusCounts.CONFIRMED ?? 0} confirmed` },
    { label: 'Order value', value: stats.orderValue != null ? formatPrice(stats.orderValue) : '—', icon: Wallet, sub: 'sum of non-cancelled orders' },
    { label: 'Pending payment', value: stats.statusCounts.PAYMENT_PENDING ?? 0, icon: PackageX, sub: 'awaiting payment' },
  ]

  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, sub }) => (
          <div key={label} className="rounded-xl border border-ink-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-ink-500">{label}</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><Icon className="h-4 w-4" /></span>
            </div>
            <p className="mt-3 text-2xl font-bold text-ink-900">{value}</p>
            <p className="mt-1 text-xs text-ink-400">{sub}</p>
          </div>
        ))}
      </div>

      {/* Status breakdown */}
      <div className="rounded-xl border border-ink-200 bg-white p-5">
        <h2 className="font-bold text-ink-900">Orders by status</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {Object.entries(stats.statusCounts).length === 0 && (
            <p className="text-sm text-ink-400">No orders yet.</p>
          )}
          {Object.entries(stats.statusCounts).map(([status, count]) => (
            <span key={status} className="rounded-full bg-ink-100 px-3 py-1 text-xs font-semibold text-ink-700">
              {status.replace(/_/g, ' ')}: {count}
            </span>
          ))}
        </div>
        <p className="mt-3 text-xs text-ink-400">
          Computed from up to 100 most recent orders — not a full historical aggregate.
        </p>
      </div>

      {/* Recent orders */}
      <div className="overflow-hidden rounded-xl border border-ink-200 bg-white">
        <div className="border-b border-ink-200 px-5 py-4">
          <h2 className="font-bold text-ink-900">Recent orders</h2>
        </div>
        {stats.recentOrders.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-ink-400">No orders yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-ink-200 bg-ink-50 text-left text-xs font-semibold uppercase tracking-wider text-ink-500">
              <tr>
                <th className="px-5 py-3">Order</th>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {stats.recentOrders.map((o) => (
                <tr key={o.id} className="hover:bg-ink-50">
                  <td className="px-5 py-3 font-mono text-xs font-semibold text-brand-700">#{o.id.slice(0, 8)}</td>
                  <td className="px-5 py-3 text-ink-600">{o.userEmail}</td>
                  <td className="px-5 py-3 text-ink-500">{formatDate(o.createdAt)}</td>
                  <td className="px-5 py-3">
                    <span className="rounded-full bg-ink-100 px-2.5 py-0.5 text-xs font-semibold text-ink-700">
                      {o.status.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right font-semibold">{formatPrice(Number(o.totalAmount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
