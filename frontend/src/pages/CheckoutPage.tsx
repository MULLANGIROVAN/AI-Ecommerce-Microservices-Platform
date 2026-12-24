import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, XCircle, Clock, Lock, AlertTriangle, CreditCard, Banknote, Smartphone } from 'lucide-react'
import { useCart } from '@/context/CartContext'
import { formatPrice, formatDate } from '@/utils/format'
import { placeOrderAndPay, payExistingOrder, type CheckoutResult, type CheckoutStage, type PaymentMethod } from '@/services/checkout'
import { getOrder } from '@/services/orders'
import { Button } from '@/components/ui/button'
import { Loading } from '@/components/common/Loading'
import { SectionHeading } from '@/components/common/SectionHeading'
import type { Order } from '@/types'

const STAGE_LABELS: Record<Exclude<CheckoutStage, 'idle' | 'done'>, string> = {
  revalidating: 'Verifying product availability…',
  'creating-order': 'Placing your order…',
  'initiating-payment': 'Starting payment…',
  'verifying-payment': 'Confirming payment with provider…',
  'order-unknown': 'Resolving order status…',
}

export function CheckoutPage() {
  const { lines, subtotal, clear } = useCart()
  const [stage, setStage] = useState<CheckoutStage>('idle')
  const [result, setResult] = useState<CheckoutResult | null>(null)
  const [retrying, setRetrying] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI')

  const processing = stage !== 'idle' && stage !== 'done' && stage !== 'order-unknown'

  const onPlaceOrder = async () => {
    if (processing) return // duplicate-submit guard
    setResult(null)
    const res = await placeOrderAndPay(lines, { onStage: setStage, paymentMethod })
    setResult(res)
    setStage(res.stage)
    // Order creation is the established outcome — safe to clear the cart
    // even if payment later fails (it can be retried from the order page).
    if (res.order) clear()
  }

  const onRetryPayment = async (order: Order) => {
    setRetrying(true)
    try {
      const r = await payExistingOrder(order.id)
      const fresh = await getOrder(order.id)
      setResult({
        stage: 'done',
        order: fresh ?? order,
        paymentStatus: r.paymentStatus,
        simulated: r.simulated,
        error: r.error,
      })
      setStage('done')
    } catch (e) {
      setResult({
        stage: 'done',
        order,
        error: e instanceof Error ? e.message : 'Payment retry failed',
      })
    } finally {
      setRetrying(false)
    }
  }

  // ---- Terminal states -------------------------------------------------

  if (result?.stage === 'done' && result.order) {
    const { order } = result
    const isCod = paymentMethod === 'COD'
    const paid = result.paymentStatus === 'SUCCESS'
    const failed = result.paymentStatus === 'FAILED'
    const pending = !paid && !failed

    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        {isCod ? (
          <CheckCircle2 className="mx-auto h-16 w-16 text-brand-500" />
        ) : paid ? (
          <CheckCircle2 className="mx-auto h-16 w-16 text-brand-500" />
        ) : failed ? (
          <XCircle className="mx-auto h-16 w-16 text-red-500" />
        ) : (
          <Clock className="mx-auto h-16 w-16 text-amber-500" />
        )}
        <h1 className="mt-4 text-2xl font-bold text-ink-900">
          {isCod ? 'Order placed!' : paid ? 'Payment successful!' : failed ? 'Payment failed' : 'Payment pending'}
        </h1>
        <p className="mt-2 text-sm text-ink-500">
          Order <span className="font-mono font-semibold">{order.id.slice(0, 8)}</span> ·{' '}
          {formatPrice(Number(order.totalAmount))} · placed {formatDate(order.createdAt)}
        </p>
        {isCod && (
          <p className="mt-3 inline-block rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
            Cash on Delivery — pay {formatPrice(Number(order.totalAmount))} when your order arrives
          </p>
        )}
        {result.simulated && !isCod && (
          <p className="mt-3 inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
            Simulation / Test Payment — no real money was charged
          </p>
        )}
        {result.error && (
          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {result.error}
          </p>
        )}
        <div className="mt-4 rounded-2xl border border-ink-200 bg-white p-5 text-left">
          <p className="text-sm font-semibold text-ink-700">Items</p>
          <ul className="mt-2 space-y-1.5 text-sm text-ink-600">
            {order.items.map((i) => (
              <li key={i.productId} className="flex justify-between">
                <span>{i.productName} × {i.quantity}</span>
                <span className="font-medium">{formatPrice(Number(i.subtotal))}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-between border-t border-ink-200 pt-3 text-sm font-bold">
            <span>Order total</span><span>{formatPrice(Number(order.totalAmount))}</span>
          </div>
        </div>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {/* COD payments stay PENDING until delivery — there is no
              provider to verify against, so no "check status" button. */}
          {pending && !isCod && (
            <Button variant="outline" onClick={() => onRetryPayment(order)} disabled={retrying}>
              {retrying ? 'Checking…' : 'Check payment status'}
            </Button>
          )}
          <Link to={`/orders/${order.id}`}><Button variant={paid ? 'default' : 'outline'}>View order</Button></Link>
          <Link to="/products"><Button variant="outline">Continue shopping</Button></Link>
        </div>
      </div>
    )
  }

  if (result?.stage === 'order-unknown') {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <AlertTriangle className="mx-auto h-14 w-14 text-amber-500" />
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Order status unknown</h1>
        <p className="mt-2 text-sm text-ink-500">{result.error}</p>
        <p className="mt-2 text-xs text-ink-400">
          Your cart was kept and the same request will be retried safely — the backend
          deduplicates by idempotency key, so no duplicate order can be created.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Button onClick={onPlaceOrder}>Retry order</Button>
          <Link to="/orders"><Button variant="outline">Check my orders</Button></Link>
        </div>
      </div>
    )
  }

  // ---- Review / processing --------------------------------------------

  if (lines.length === 0 && stage === 'idle') {
    return (
      <div className="mx-auto max-w-7xl px-4 py-24 text-center">
        <h1 className="text-2xl font-bold text-ink-900">Nothing to check out</h1>
        <Link to="/products" className="mt-4 inline-block"><Button>Browse products</Button></Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <SectionHeading title="Checkout" subtitle="Review your order and pay" />

      {result?.problems && result.problems.length > 0 && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
          <p className="text-sm font-semibold text-red-800">Some items need attention:</p>
          <ul className="mt-1 list-inside list-disc text-sm text-red-700">
            {result.problems.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </div>
      )}
      {result?.error && stage === 'idle' && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {result.error}
        </div>
      )}

      {processing ? (
        <div className="flex flex-col items-center rounded-2xl border border-ink-200 bg-white py-20">
          <Loading label={STAGE_LABELS[stage as keyof typeof STAGE_LABELS] ?? 'Processing…'} />
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
          <div className="space-y-6">
            {/* Items */}
            <section className="rounded-2xl border border-ink-200 bg-white p-6">
              <h2 className="font-bold text-ink-900">Items ({lines.length})</h2>
              <ul className="mt-4 divide-y divide-ink-100">
                {lines.map(({ product, quantity }) => (
                  <li key={product.id} className="flex items-center gap-4 py-3">
                    <img src={product.imageUrl} alt={product.name} className="h-14 w-14 rounded-xl object-cover" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-ink-900">{product.name}</p>
                      <p className="text-xs text-ink-500">Qty {quantity} · {formatPrice(product.price)} each</p>
                    </div>
                    <span className="text-sm font-semibold">{formatPrice(product.price * quantity)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 rounded-xl bg-ink-50 px-3 py-2 text-xs text-ink-500">
                Prices and stock are re-verified with the catalog when you place the order —
                the amounts shown are estimates until then.
              </p>
            </section>

            {/* Payment method */}
            <section className="rounded-2xl border border-ink-200 bg-white p-6">
              <h2 className="flex items-center gap-2 font-bold text-ink-900">
                <CreditCard className="h-5 w-5 text-brand-600" /> Payment method
              </h2>
              <div className="mt-4 space-y-3">
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors ${
                    paymentMethod === 'UPI'
                      ? 'border-brand-500 bg-brand-50'
                      : 'border-ink-200 hover:border-ink-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment-method"
                    checked={paymentMethod === 'UPI'}
                    onChange={() => setPaymentMethod('UPI')}
                    className="accent-brand-600"
                  />
                  <Smartphone className="h-5 w-5 text-brand-600" />
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-ink-900">UPI / Razorpay</p>
                    <p className="text-xs text-ink-500">
                      Pay online via UPI, cards or netbanking — powered by Razorpay.
                    </p>
                  </div>
                </label>
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors ${
                    paymentMethod === 'COD'
                      ? 'border-brand-500 bg-brand-50'
                      : 'border-ink-200 hover:border-ink-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment-method"
                    checked={paymentMethod === 'COD'}
                    onChange={() => setPaymentMethod('COD')}
                    className="accent-brand-600"
                  />
                  <Banknote className="h-5 w-5 text-brand-600" />
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-ink-900">Cash on Delivery</p>
                    <p className="text-xs text-ink-500">
                      Pay in cash when your order arrives — no online payment needed.
                    </p>
                  </div>
                </label>
              </div>
            </section>
          </div>

          {/* Summary */}
          <aside className="h-fit rounded-2xl border border-ink-200 bg-white p-6">
            <h2 className="font-bold text-ink-900">Order summary</h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between"><dt className="text-ink-500">Subtotal</dt><dd className="font-medium">{formatPrice(subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-500">Order total (final at placement)</dt><dd className="font-bold">{formatPrice(subtotal)}</dd></div>
            </dl>
            <Button size="lg" className="mt-6 w-full" onClick={onPlaceOrder} disabled={processing}>
              <Lock className="h-4 w-4" /> {paymentMethod === 'COD' ? 'Place order' : 'Place order & pay'}
            </Button>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-ink-400">
              <Lock className="h-3 w-3" /> Orders are idempotent — safe to retry
            </p>
          </aside>
        </div>
      )}
    </div>
  )
}
