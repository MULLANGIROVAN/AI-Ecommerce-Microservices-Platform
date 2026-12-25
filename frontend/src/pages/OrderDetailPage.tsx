import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Package, CreditCard } from 'lucide-react'
import { getOrder, cancelOrder, requestCancelOrder, CUSTOMER_CANCELLABLE } from '@/services/orders'
import { getMyPayments } from '@/services/payments'
import { payExistingOrder, payCodOrderOnline } from '@/services/checkout'
import { formatDate, formatPrice } from '@/utils/format'
import { Button } from '@/components/ui/button'
import { Loading } from '@/components/common/Loading'
import { OrderTracker } from '@/components/common/OrderTracker'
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

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>()
  const validId = id != null && UUID_RE.test(id)
  const [order, setOrder] = useState<Order | null>(null)
  const [payment, setPayment] = useState<Payment | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'not-found' | 'error'>('loading')
  const [busy, setBusy] = useState<'cancel' | 'pay' | 'request' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionInfo, setActionInfo] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!validId || !id) {
      setStatus('not-found')
      return
    }
    setStatus('loading')
    try {
      const o = await getOrder(id)
      if (!o) {
        setStatus('not-found')
        return
      }
      setOrder(o)
      setStatus('ready')
      // Payment for this order — payments API has no orderId lookup, so
      // match within the customer's own payment list.
      try {
        const page = await getMyPayments(0, 100)
        setPayment(page.content.find((p) => p.orderId === o.id) ?? null)
      } catch {
        /* payment info is optional */
      }
    } catch {
      setStatus('error')
    }
  }, [id, validId])

  useEffect(() => {
    void load()
  }, [load])

  const onCancel = async () => {
    if (!order) return
    if (!window.confirm(`Cancel order ${order.id.slice(0, 8)}? Reserved stock will be released.`)) return
    setBusy('cancel')
    setActionError(null)
    try {
      await cancelOrder(order.id)
      await load()
    } catch {
      setActionError('This order can no longer be cancelled.')
    } finally {
      setBusy(null)
    }
  }

  const onRequestCancel = async () => {
    if (!order) return
    if (!window.confirm(`Request cancellation for order ${order.id.slice(0, 8)}? An admin will review it — if approved, your payment is refunded.`)) return
    setBusy('request')
    setActionError(null)
    try {
      await requestCancelOrder(order.id)
      await load()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not submit the cancellation request')
    } finally {
      setBusy(null)
    }
  }

  const onPayOnline = async () => {
    if (!order) return
    setBusy('pay')
    setActionError(null)
    setActionInfo(null)
    try {
      const r = await payCodOrderOnline(order.id)
      setActionInfo(`Payment status: ${r.paymentStatus}${r.simulated ? ' (simulated)' : ''}`)
      await load()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Payment failed to start')
    } finally {
      setBusy(null)
    }
  }

  const onPay = async () => {
    if (!order) return
    setBusy('pay')
    setActionError(null)
    setActionInfo(null)
    try {
      const r = await payExistingOrder(order.id)
      setActionInfo(`Payment status: ${r.paymentStatus}${r.simulated ? ' (simulated)' : ''}`)
      await load()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Payment failed to start')
    } finally {
      setBusy(null)
    }
  }

  if (status === 'loading') {
    return <div className="mx-auto max-w-4xl px-4 py-16"><Loading label="Loading order…" /></div>
  }

  if (status !== 'ready' || !order) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-24 text-center">
        <Package className="mx-auto h-14 w-14 text-ink-300" />
        <h1 className="mt-4 text-2xl font-bold text-ink-900">
          {status === 'error' ? 'Could not load order' : 'Order not found'}
        </h1>
        <p className="mt-2 text-sm text-ink-500">
          {status === 'error'
            ? 'The order service is unavailable right now.'
            : 'This order does not exist or belongs to another account.'}
        </p>
        <Link to="/orders" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-brand-700 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to my orders
        </Link>
      </div>
    )
  }

  const payable = ['PENDING', 'PAYMENT_PENDING', 'PAYMENT_FAILED'].includes(order.status)
  // COD orders confirm at checkout with the cash payment still PENDING —
  // they can be cancelled until processing starts, and the customer can
  // switch to online payment. Online-paid orders cannot be cancelled
  // (returns handle those once delivered).
  const isCod = payment?.paymentMethod === 'COD'
  const codPayable = isCod && payment?.status === 'PENDING' && order.status === 'CONFIRMED'
  const cancellable = isCod && (CUSTOMER_CANCELLABLE.has(order.status) || order.status === 'CONFIRMED')
  // Paid orders before shipping can ask for cancellation — an admin
  // approves (refund + cancel) or rejects. COD orders keep the instant
  // cancel above; a COD order already in PROCESSING can still request.
  const cancelRequestable = order.status === 'PROCESSING'
    || (order.status === 'CONFIRMED' && !isCod)
  const cancelRequested = order.status === 'CANCEL_REQUESTED'

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <Link to="/orders" className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-ink-500 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" /> Back to my orders
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-mono text-2xl font-bold text-ink-900">Order #{order.id.slice(0, 8)}</h1>
          <p className="mt-1 text-sm text-ink-500">
            Placed {formatDate(order.createdAt)} · Updated {formatDate(order.updatedAt)}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${STATUS_STYLES[order.status] ?? 'bg-ink-100 text-ink-700'}`}>
          {order.status.replace(/_/g, ' ')}
        </span>
      </div>

      {actionError && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{actionError}</div>
      )}
      {actionInfo && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{actionInfo}</div>
      )}

      <OrderTracker
        status={order.status}
        createdAt={order.createdAt}
        confirmedAt={order.confirmedAt}
        shippedAt={order.shippedAt}
        deliveredAt={order.deliveredAt}
        cancelledAt={order.cancelledAt}
      />

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="rounded-2xl border border-ink-200 bg-white p-6">
          <h2 className="font-bold text-ink-900">Items</h2>
          <ul className="mt-4 divide-y divide-ink-100">
            {order.items.map((item) => (
              <li key={item.productId} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-medium text-ink-900">{item.productName}</p>
                  <p className="text-xs text-ink-500">
                    {formatPrice(Number(item.unitPrice))} × {item.quantity}
                  </p>
                </div>
                <span className="font-semibold">{formatPrice(Number(item.subtotal))}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex justify-between border-t border-ink-200 pt-4 text-base font-bold">
            <span>Total</span><span>{formatPrice(Number(order.totalAmount))}</span>
          </div>
        </section>

        <aside className="space-y-4">
          {payment && (
            <section className="rounded-2xl border border-ink-200 bg-white p-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink-900">
                <CreditCard className="h-4 w-4 text-brand-600" /> Payment
              </h2>
              <dl className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-ink-500">Status</dt>
                  <dd className="font-semibold">
                    {payment.status.replace(/_/g, ' ')}
                    {isCod && payment.status === 'PENDING' && (
                      <span className="ml-1 font-normal text-ink-400">(cash on delivery)</span>
                    )}
                  </dd>
                </div>
                <div className="flex justify-between"><dt className="text-ink-500">Amount</dt><dd className="font-semibold">{formatPrice(payment.amount)} {payment.currency}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-500">Provider</dt><dd className="font-semibold">{payment.provider}{payment.simulated ? ' (simulated)' : ''}</dd></div>
                {payment.failureReason && (
                  <div className="flex justify-between"><dt className="text-ink-500">Reason</dt><dd className="text-red-600">{payment.failureReason}</dd></div>
                )}
              </dl>
            </section>
          )}

          <section className="rounded-2xl border border-ink-200 bg-white p-5">
            <h2 className="text-sm font-bold text-ink-900">Actions</h2>
            <div className="mt-3 space-y-2">
              {payable && (
                <Button className="w-full" onClick={onPay} disabled={busy != null}>
                  {busy === 'pay' ? 'Processing…' : order.status === 'PAYMENT_FAILED' ? 'Retry payment' : 'Pay now'}
                </Button>
              )}
              {codPayable && (
                <Button className="w-full" onClick={onPayOnline} disabled={busy != null}>
                  {busy === 'pay' ? 'Processing…' : 'Pay now via UPI'}
                </Button>
              )}
              {cancellable && (
                <Button variant="outline" className="w-full border-red-200 text-red-700 hover:bg-red-50" onClick={onCancel} disabled={busy != null}>
                  {busy === 'cancel' ? 'Cancelling…' : 'Cancel order'}
                </Button>
              )}
              {cancelRequestable && (
                <Button variant="outline" className="w-full border-amber-300 text-amber-700 hover:bg-amber-50" onClick={onRequestCancel} disabled={busy != null}>
                  {busy === 'request' ? 'Submitting…' : 'Request cancellation'}
                </Button>
              )}
              {cancelRequested && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Cancellation requested — awaiting admin approval.
                  {order.statusBeforeCancelRequest && ` Order was ${order.statusBeforeCancelRequest.replace(/_/g, ' ').toLowerCase()}.`}
                </p>
              )}
              {!payable && !codPayable && !cancellable && !cancelRequestable && !cancelRequested && (
                <p className="text-xs text-ink-400">No actions available for this order status.</p>
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
