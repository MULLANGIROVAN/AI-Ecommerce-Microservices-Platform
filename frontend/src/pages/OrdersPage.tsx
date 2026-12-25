import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Package, ChevronDown, ChevronUp } from 'lucide-react'
import { getMyOrders, cancelOrder, CUSTOMER_CANCELLABLE } from '@/services/orders'
import { getMyPayments, type PaymentPage } from '@/services/payments'
import { formatDate, formatPrice } from '@/utils/format'
import { useAuth } from '@/context/AuthContext'
import { SectionHeading } from '@/components/common/SectionHeading'
import { Loading } from '@/components/common/Loading'
import { ErrorState } from '@/components/common/ErrorState'
import { cn } from '@/lib/utils'
import type { Order, Payment } from '@/types'

const STATUS_STYLES: Record<string, string> = {
  DELIVERED: 'bg-brand-100 text-brand-800',
  SHIPPED: 'bg-blue-100 text-blue-800',
  PROCESSING: 'bg-amber-100 text-amber-800',
  CONFIRMED: 'bg-emerald-100 text-emerald-800',
  PAYMENT_PENDING: 'bg-amber-100 text-amber-800',
  PAYMENT_FAILED: 'bg-red-100 text-red-800',
  CANCEL_REQUESTED: 'bg-violet-100 text-violet-800',
  PENDING: 'bg-ink-100 text-ink-700',
  CANCELLED: 'bg-red-100 text-red-800',
}

const PAYMENT_STYLES: Record<string, string> = {
  SUCCESS: 'bg-emerald-100 text-emerald-800',
  PENDING: 'bg-amber-100 text-amber-800',
  INITIATED: 'bg-ink-100 text-ink-600',
  FAILED: 'bg-red-100 text-red-800',
  REFUND_PENDING: 'bg-amber-100 text-amber-800',
  REFUNDED: 'bg-blue-100 text-blue-800',
}

export function OrdersPage() {
  const { isAuthenticated } = useAuth()
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [payments, setPayments] = useState<Map<string, Payment>>(new Map())
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState<string | null>(null)
  const [cancelError, setCancelError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [o, p] = await Promise.all([getMyOrders(), getMyPayments(0, 100)])
      setOrders(o)
      const map = new Map<string, Payment>()
      // Payments arrive newest-first — keep the FIRST (latest) payment
      // per order so a superseded COD attempt doesn't mask a later SUCCESS.
      for (const pay of (p as PaymentPage).content) {
        if (!map.has(pay.orderId)) map.set(pay.orderId, pay)
      }
      setPayments(map)
    } catch {
      setError('Could not load your orders. Please try again.')
      setOrders([])
    }
  }, [])

  useEffect(() => {
    if (isAuthenticated) void load()
  }, [isAuthenticated, load])

  const onCancel = async (order: Order) => {
    if (!window.confirm(`Cancel order ${order.id.slice(0, 8)}? Reserved stock will be released.`)) return
    setCancelling(order.id)
    setCancelError(null)
    try {
      await cancelOrder(order.id)
      await load()
    } catch {
      setCancelError(`Could not cancel order ${order.id.slice(0, 8)} — it may no longer be cancellable.`)
    } finally {
      setCancelling(null)
    }
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-24 text-center">
        <Package className="mx-auto h-16 w-16 text-ink-300" />
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Sign in to view orders</h1>
        <p className="mt-2 text-sm text-ink-500">Your order history is private to your account.</p>
        <Link to="/login" className="mt-6 inline-block rounded-xl bg-brand-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">
          Sign in
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <SectionHeading title="My orders" subtitle="Track and review your purchases" />

      {cancelError && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{cancelError}</div>
      )}

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : orders === null ? (
        <Loading label="Loading your orders…" />
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-300 bg-white py-20 text-center">
          <p className="text-lg font-medium text-ink-700">No orders yet</p>
          <Link to="/products" className="mt-4 inline-block text-sm font-medium text-brand-700 hover:underline">
            Start shopping →
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const open = expanded === order.id
            const payment = payments.get(order.id)
            // Cancel is offered for COD orders only (pre-processing) —
            // online-paid orders are handled via returns once delivered.
            const isCod = payment?.paymentMethod === 'COD'
            const cancellable = isCod && (CUSTOMER_CANCELLABLE.has(order.status) || order.status === 'CONFIRMED')
            return (
              <div key={order.id} className="overflow-hidden rounded-2xl border border-ink-200 bg-white">
                <button
                  type="button"
                  onClick={() => setExpanded(open ? null : order.id)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
                    <Link
                      to={`/orders/${order.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-mono text-sm font-semibold text-brand-700 hover:underline"
                    >
                      #{order.id.slice(0, 8)}
                    </Link>
                    <span className="text-sm text-ink-500">{formatDate(order.createdAt)}</span>
                    <span className="text-sm text-ink-500">{order.items.reduce((s, i) => s + i.quantity, 0)} items</span>
                    {payment && (
                      <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', PAYMENT_STYLES[payment.status] ?? 'bg-ink-100 text-ink-700')}>
                        Payment: {payment.status.replace(/_/g, ' ')}
                        {payment.simulated ? ' (sim)' : ''}
                      </span>
                    )}
                    <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', STATUS_STYLES[order.status] ?? 'bg-ink-100 text-ink-700')}>
                      {order.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-bold text-ink-900">{formatPrice(Number(order.totalAmount))}</span>
                    {open ? <ChevronUp className="h-4 w-4 text-ink-400" /> : <ChevronDown className="h-4 w-4 text-ink-400" />}
                  </div>
                </button>
                {open && (
                  <div className="border-t border-ink-100 px-5 py-4">
                    <ul className="divide-y divide-ink-100">
                      {order.items.map((item) => (
                        <li key={item.productId} className="flex items-center justify-between py-2.5 text-sm">
                          <span className="text-ink-700">
                            {item.productName} <span className="text-ink-400">× {item.quantity}</span>
                          </span>
                          <span className="font-medium text-ink-900">{formatPrice(Number(item.subtotal))}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-sm font-bold text-ink-900">
                        Total: {formatPrice(Number(order.totalAmount))}
                      </span>
                      <div className="flex items-center gap-3">
                        {cancellable && (
                          <button
                            type="button"
                            onClick={() => onCancel(order)}
                            disabled={cancelling === order.id}
                            className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50"
                          >
                            {cancelling === order.id ? 'Cancelling…' : 'Cancel order'}
                          </button>
                        )}
                        <Link to={`/orders/${order.id}`} className="text-xs font-semibold text-brand-700 hover:underline">
                          Details →
                        </Link>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
