import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, PackageX, Warehouse } from 'lucide-react'
import { getAllProducts } from '@/services/products'
import { Loading } from '@/components/common/Loading'
import { ErrorState } from '@/components/common/ErrorState'
import type { Product } from '@/types'

const LOW_STOCK_THRESHOLD = 10

// Inventory is read-only: stock mutations (PATCH /{id}/stock, reserve,
// release) are restricted to internal service calls via X-Internal-Token —
// the frontend cannot and must not adjust stock directly. Order Service
// owns reservation/release during checkout and cancellation.
export function AdminInventory() {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = () => {
    setLoading(true)
    setError(null)
    getAllProducts()
      .then(setProducts)
      .catch(() => setError('Could not load inventory.'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  const stats = useMemo(() => ({
    total: products.length,
    out: products.filter((p) => p.stockQuantity <= 0).length,
    low: products.filter((p) => p.stockQuantity > 0 && p.stockQuantity < LOW_STOCK_THRESHOLD).length,
  }), [products])

  if (loading) return <Loading label="Loading inventory…" />
  if (error) return <ErrorState message={error} onRetry={load} />

  const rows = [...products].sort((a, b) => a.stockQuantity - b.stockQuantity)

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Total SKUs', value: stats.total, icon: Warehouse, tone: 'text-ink-600 bg-ink-100' },
          { label: 'Low stock', value: stats.low, icon: AlertTriangle, tone: 'text-amber-600 bg-amber-50' },
          { label: 'Out of stock', value: stats.out, icon: PackageX, tone: 'text-red-600 bg-red-50' },
        ].map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="rounded-xl border border-ink-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-ink-500">{label}</span>
              <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}><Icon className="h-4 w-4" /></span>
            </div>
            <p className="mt-3 text-2xl font-bold text-ink-900">{value}</p>
            <p className="mt-1 text-xs text-ink-400">Low stock = fewer than {LOW_STOCK_THRESHOLD} units</p>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-ink-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-ink-200 bg-ink-50 text-left text-xs font-semibold uppercase tracking-wider text-ink-500">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3 text-right">Available stock</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {rows.map((p) => (
                <tr key={p.id} className="hover:bg-ink-50">
                  <td className="px-4 py-3 font-medium text-ink-900">{p.name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-ink-500">{p.id}</td>
                  <td className="px-4 py-3 text-ink-600">{p.category}</td>
                  <td className="px-4 py-3 text-right font-semibold">{p.stockQuantity}</td>
                  <td className="px-4 py-3">
                    {p.stockQuantity <= 0 ? (
                      <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">Out of stock</span>
                    ) : p.stockQuantity < LOW_STOCK_THRESHOLD ? (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-700">Low stock</span>
                    ) : (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">In stock</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-ink-400">
        Stock is managed by the backend: checkout reserves units and cancellation releases them.
        Direct stock adjustment is restricted to internal service calls and is not exposed here.
      </p>
    </div>
  )
}
