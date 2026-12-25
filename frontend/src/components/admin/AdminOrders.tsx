import { Fragment, useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, Ban } from 'lucide-react'
import { getAllOrders, updateOrderStatus, approveCancelOrder, rejectCancelOrder, ADMIN_TRANSITIONS } from '@/services/admin'
import { cancelOrder } from '@/services/orders'
import { Loading } from '@/components/common/Loading'
import { ErrorState } from '@/components/common/ErrorState'
import { Button } from '@/components/ui/button'
import { normalizeError } from '@/services/api'
import { formatPrice, formatDate } from '@/utils/format'
import type { Order, OrderStatus, PagedResponse } from '@/types'

const PAGE_SIZE = 20
const STATUS_OPTIONS: (OrderStatus | '')[] = [
  '', 'PENDING', 'PAYMENT_PENDING', 'PAYMENT_FAILED', 'CONFIRMED',
  'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCEL_REQUESTED', 'CANCELLED',
]

const statusBadge = (s: OrderStatus) => {
  const tone =
    s === 'DELIVERED' ? 'bg-emerald-100 text-emerald-700'
    : s === 'CANCELLED' ? 'bg-red-100 text-red-700'
    : s === 'PAYMENT_FAILED' ? 'bg-red-100 text-red-700'
    : s === 'PAYMENT_PENDING' || s === 'PENDING' ? 'bg-amber-100 text-amber-700'
    : s === 'CANCEL_REQUESTED' ? 'bg-violet-100 text-violet-700'
    : 'bg-blue-100 text-blue-700'
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{s.replace(/_/g, ' ')}</span>
}

export function AdminOrders() {
  const [data, setData] = useState<PagedResponse<Order> | null>(null)
  const [page, setPage] = useState(0)
  const [statusFilter, setStatusFilter] = useState<OrderStatus | ''>('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = () => {
    setLoading(true)
    setError(null)
    getAllOrders(page, PAGE_SIZE, 'createdAt,desc')
      .then(setData)
      .catch(() => setError('Could not load orders.'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [page])

  // The admin list endpoint has no status query param — filter applies to
  // the currently loaded page only, which is labelled in the UI.
  const rows = (data?.content ?? []).filter((o) => !statusFilter || o.status === statusFilter)

  const transition = async (order: Order, status: OrderStatus) => {
    setBusy(order.id)
    try {
      await updateOrderStatus(order.id, status)
      setNotice(`Order #${order.id.slice(0, 8)} → ${status.replace(/_/g, ' ')}`)
      load()
    } catch (e) {
      setError(normalizeError(e).message)
    } finally {
      setBusy(null)
    }
  }

  const approveCancel = async (order: Order) => {
    if (!window.confirm(`Approve cancellation for order #${order.id.slice(0, 8)}? Any successful payment will be refunded and stock released.`)) return
    setBusy(order.id)
    try {
      await approveCancelOrder(order.id)
      setNotice(`Order #${order.id.slice(0, 8)} cancelled — refund issued if paid.`)
      load()
    } catch (e) {
      setError(normalizeError(e).message)
    } finally {
      setBusy(null)
    }
  }

  const rejectCancel = async (order: Order) => {
    const reason = window.prompt(`Reject the cancellation request for order #${order.id.slice(0, 8)}?\nOptional reason shown to the customer:`)
    if (reason === null) return // cancelled prompt
    setBusy(order.id)
    try {
      await rejectCancelOrder(order.id, reason.trim() || undefined)
      setNotice(`Cancellation request for order #${order.id.slice(0, 8)} rejected.`)
      load()
    } catch (e) {
      setError(normalizeError(e).message)
    } finally {
      setBusy(null)
    }
  }

  const cancel = async (order: Order) => {
    if (!window.confirm(`Cancel order #${order.id.slice(0, 8)}? Stock will be released by the backend.`)) return
    setBusy(order.id)
    try {
      await cancelOrder(order.id)
      setNotice(`Order #${order.id.slice(0, 8)} cancelled.`)
      load()
    } catch (e) {
      setError(normalizeError(e).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as OrderStatus | '')}
          className="h-10 rounded-lg border border-ink-300 bg-white px-3 text-sm text-ink-800"
        >
          {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s ? s.replace(/_/g, ' ') : 'All statuses'}</option>)}
        </select>
        {statusFilter && (
          <span className="text-xs text-ink-400">Filter applies to the loaded page — the API has no status query param.</span>
        )}
      </div>

      {notice && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">{notice}</p>}

      {loading ? (
        <Loading label="Loading orders…" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-ink-200 bg-white px-6 py-12 text-center text-sm text-ink-500">
          No orders{statusFilter ? ` with status ${statusFilter.replace(/_/g, ' ')}` : ''} on this page.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-ink-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-ink-200 bg-ink-50 text-left text-xs font-semibold uppercase tracking-wider text-ink-500">
                <tr>
                  <th className="w-8 px-4 py-3" />
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {rows.map((o) => {
                  const open = expanded === o.id
                  const transitions = ADMIN_TRANSITIONS[o.status] ?? []
                  const cancellable = ['PENDING', 'PAYMENT_PENDING', 'PAYMENT_FAILED'].includes(o.status)
                  return (
                    <Fragment key={o.id}>
                      <tr className="cursor-pointer hover:bg-ink-50" onClick={() => setExpanded(open ? null : o.id)}>
                        <td className="px-4 py-3 text-ink-400">{open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-brand-700">#{o.id.slice(0, 8)}</td>
                        <td className="px-4 py-3 text-ink-600">{o.userEmail}</td>
                        <td className="px-4 py-3 text-ink-500">{formatDate(o.createdAt)}</td>
                        <td className="px-4 py-3">{statusBadge(o.status)}</td>
                        <td className="px-4 py-3 text-right font-semibold">{formatPrice(Number(o.totalAmount))}</td>
                      </tr>
                      {open && (
                        <tr className="bg-ink-50/60">
                          <td colSpan={6} className="px-4 py-4">
                            <div className="grid gap-4 md:grid-cols-2">
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Items</p>
                                <ul className="mt-2 space-y-1 text-sm">
                                  {o.items.map((it) => (
                                    <li key={it.productId} className="flex justify-between text-ink-700">
                                      <span>{it.productName} × {it.quantity}</span>
                                      <span className="font-medium">{formatPrice(Number(it.subtotal))}</span>
                                    </li>
                                  ))}
                                </ul>
                                <p className="mt-2 text-xs text-ink-400">
                                  Created {formatDate(o.createdAt)} · Updated {formatDate(o.updatedAt)}
                                </p>
                              </div>
                              <div className="flex flex-col items-start gap-2">
                                <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Actions</p>
                                {transitions.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {transitions.map((s) => (
                                      <Button
                                        key={s}
                                        size="sm"
                                        variant={s === 'CANCELLED' ? 'outline' : 'default'}
                                        disabled={busy === o.id}
                                        onClick={(e) => { e.stopPropagation(); transition(o, s) }}
                                      >
                                        → {s.replace(/_/g, ' ')}
                                      </Button>
                                    ))}
                                  </div>
                                )}
                                {cancellable && (
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    disabled={busy === o.id}
                                    onClick={(e) => { e.stopPropagation(); cancel(o) }}
                                  >
                                    <Ban className="h-3.5 w-3.5" /> Cancel order
                                  </Button>
                                )}
                                {o.status === 'CANCEL_REQUESTED' && (
                                  <div className="flex flex-col gap-1.5">
                                    <p className="text-xs text-ink-500">
                                      Customer requested cancellation
                                      {o.statusBeforeCancelRequest && ` (was ${o.statusBeforeCancelRequest.replace(/_/g, ' ').toLowerCase()})`}.
                                      Approving refunds any successful payment.
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                      <Button size="sm" disabled={busy === o.id} onClick={(e) => { e.stopPropagation(); approveCancel(o) }}>
                                        Approve & refund
                                      </Button>
                                      <Button size="sm" variant="outline" disabled={busy === o.id} onClick={(e) => { e.stopPropagation(); rejectCancel(o) }}>
                                        Reject
                                      </Button>
                                    </div>
                                  </div>
                                )}
                                {transitions.length === 0 && !cancellable && o.status !== 'CANCEL_REQUESTED' && (
                                  <p className="text-sm text-ink-400">No further transitions allowed.</p>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
          {data && data.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-ink-200 px-4 py-3 text-sm">
              <span className="text-ink-500">Page {data.number + 1} of {data.totalPages} · {data.totalElements} orders</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
                <Button variant="outline" size="sm" disabled={page + 1 >= data.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
