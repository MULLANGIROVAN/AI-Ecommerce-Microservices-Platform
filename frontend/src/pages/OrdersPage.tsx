import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Package, ChevronDown, ChevronUp } from 'lucide-react'
import { MOCK_ORDERS } from '@/data/mock'
import { formatDate, formatPrice } from '@/utils/format'
import { useAuth } from '@/context/AuthContext'
import { SectionHeading } from '@/components/common/SectionHeading'
import { cn } from '@/lib/utils'

const STATUS_STYLES: Record<string, string> = {
  DELIVERED: 'bg-brand-100 text-brand-800',
  SHIPPED: 'bg-blue-100 text-blue-800',
  PROCESSING: 'bg-amber-100 text-amber-800',
  CONFIRMED: 'bg-emerald-100 text-emerald-800',
  PAYMENT_PENDING: 'bg-amber-100 text-amber-800',
  PAYMENT_FAILED: 'bg-red-100 text-red-800',
  PENDING: 'bg-ink-100 text-ink-700',
  CANCELLED: 'bg-red-100 text-red-800',
}

export function OrdersPage() {
  const { isAuthenticated } = useAuth()
  const [expanded, setExpanded] = useState<string | null>(null)

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-24 text-center">
        <Package className="mx-auto h-16 w-16 text-ink-300" />
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Sign in to view orders</h1>
        <p className="mt-2 text-sm text-ink-500">Your order history is private to your account.</p>
        <Link to="/login" className="mt-6 inline-block rounded-lg bg-brand-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">
          Sign in
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <SectionHeading title="My orders" subtitle="Track and review your purchases" />

      {MOCK_ORDERS.length === 0 ? (
        <div className="rounded-xl border border-dashed border-ink-300 bg-white py-20 text-center">
          <p className="text-lg font-medium text-ink-700">No orders yet</p>
          <Link to="/products" className="mt-4 inline-block text-sm font-medium text-brand-700 hover:underline">
            Start shopping →
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {MOCK_ORDERS.map((order) => {
            const open = expanded === order.id
            return (
              <div key={order.id} className="overflow-hidden rounded-xl border border-ink-200 bg-white">
                <button
                  type="button"
                  onClick={() => setExpanded(open ? null : order.id)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
                    <span className="font-mono text-sm font-semibold text-ink-900">#{order.id.replace('ord_mock_', 'MOCK-')}</span>
                    <span className="text-sm text-ink-500">{formatDate(order.createdAt)}</span>
                    <span className="text-sm text-ink-500">{order.items.reduce((s, i) => s + i.quantity, 0)} items</span>
                    <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', STATUS_STYLES[order.status] ?? 'bg-ink-100 text-ink-700')}>
                      {order.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-bold text-ink-900">{formatPrice(order.totalAmount)}</span>
                    {open ? <ChevronUp className="h-4 w-4 text-ink-400" /> : <ChevronDown className="h-4 w-4 text-ink-400" />}
                  </div>
                </button>
                {open && (
                  <div className="border-t border-ink-100 px-5 py-4">
                    <ul className="divide-y divide-ink-100">
                      {order.items.map((item, i) => (
                        <li key={i} className="flex items-center justify-between py-2.5 text-sm">
                          <span className="text-ink-700">{item.productName} <span className="text-ink-400">× {item.quantity}</span></span>
                          <span className="font-medium text-ink-900">{formatPrice(item.subtotal)}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 flex justify-end text-sm font-bold text-ink-900">
                      Total: {formatPrice(order.totalAmount)}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
      <p className="mt-6 text-center text-xs text-ink-400">
        Mock order data — real orders come from GET /api/orders/my-orders once auth is connected.
      </p>
    </div>
  )
}
