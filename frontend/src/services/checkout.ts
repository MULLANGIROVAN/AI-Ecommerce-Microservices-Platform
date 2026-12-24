import { createOrder, type OrderItemInput } from './orders'
import { initiatePayment, verifyPayment } from './payments'
import { getProductById } from './products'
import { normalizeError } from './api'
import type { Order } from '@/types'
import type { CartLine } from '@/context/CartContext'

// Checkout orchestration. The backend is authoritative for prices, stock
// and payment outcome — cart data is display-only and always revalidated.

export interface RevalidationResult {
  ok: boolean
  items: OrderItemInput[]
  problems: string[]
}

// Fetch fresh product data for every cart line. Backend order creation
// re-checks stock atomically, but this gives the user early, specific
// feedback (deleted product, insufficient stock, catalog unreachable).
export async function revalidateCart(lines: CartLine[]): Promise<RevalidationResult> {
  const problems: string[] = []
  const items: OrderItemInput[] = []

  await Promise.all(
    lines.map(async ({ product, quantity }) => {
      try {
        const fresh = await getProductById(product.id)
        if (!fresh) {
          problems.push(`"${product.name}" is no longer available`)
          return
        }
        if (fresh.stockQuantity < quantity) {
          problems.push(
            fresh.stockQuantity <= 0
              ? `"${fresh.name}" is out of stock`
              : `Only ${fresh.stockQuantity} × "${fresh.name}" available (you have ${quantity})`,
          )
          return
        }
        items.push({ productId: fresh.id, quantity })
      } catch {
        problems.push(`Could not verify "${product.name}" — catalog unreachable`)
      }
    }),
  )

  return { ok: problems.length === 0 && items.length === lines.length, items, problems }
}

// --- Order idempotency -------------------------------------------------
// One logical checkout attempt = one Idempotency-Key. The key is stored in
// sessionStorage together with a fingerprint of the cart contents:
//  - retrying the SAME cart reuses the key (backend returns the same order,
//    even if the first response was lost to a timeout)
//  - changing the cart or completing checkout generates a fresh key
// The key is NEVER regenerated on a network retry of the same submit.

const ORDER_KEY_STORAGE = 'ecom.checkout.orderKey'

function cartFingerprint(lines: CartLine[]): string {
  return lines
    .map((l) => `${l.product.id}:${l.quantity}`)
    .sort()
    .join('|')
}

export function getOrderIdempotencyKey(lines: CartLine[]): string {
  const fingerprint = cartFingerprint(lines)
  try {
    const stored = JSON.parse(sessionStorage.getItem(ORDER_KEY_STORAGE) ?? 'null') as
      | { key: string; fingerprint: string }
      | null
    if (stored && stored.fingerprint === fingerprint) return stored.key
  } catch {
    /* corrupted storage — fall through to a fresh key */
  }
  const key = crypto.randomUUID()
  sessionStorage.setItem(ORDER_KEY_STORAGE, JSON.stringify({ key, fingerprint }))
  return key
}

export function clearOrderIdempotencyKey(): void {
  sessionStorage.removeItem(ORDER_KEY_STORAGE)
}

// --- Full checkout -----------------------------------------------------

export type CheckoutStage =
  | 'idle'
  | 'revalidating'
  | 'creating-order'
  | 'initiating-payment'
  | 'verifying-payment'
  | 'done'
  | 'order-unknown' // createOrder outcome ambiguous (timeout/network)

// 'UPI' goes through the payment provider (Razorpay when keys are
// configured, mock otherwise). 'COD' skips the provider entirely —
// payment-service records the payment as PENDING (cash collected on
// delivery) and confirms the order; the customer can switch to online
// payment later via payCodOrderOnline.
export type PaymentMethod = 'UPI' | 'COD'

export interface CheckoutResult {
  stage: CheckoutStage
  order?: Order
  paymentStatus?: string
  paymentId?: string
  simulated?: boolean
  error?: string
  problems?: string[]
}

export interface CheckoutDeps {
  onStage?: (stage: CheckoutStage) => void
  paymentMethod?: PaymentMethod
}

// Runs the full purchase: revalidate -> create order (idempotent) ->
// initiate payment (idempotent per order) -> verify with provider.
// Never throws for expected failures — returns a CheckoutResult instead.
export async function placeOrderAndPay(
  lines: CartLine[],
  deps: CheckoutDeps = {},
): Promise<CheckoutResult> {
  const emit = (stage: CheckoutStage) => deps.onStage?.(stage)

  emit('revalidating')
  const check = await revalidateCart(lines)
  if (!check.ok) {
    return { stage: 'idle', problems: check.problems, error: 'Some items need attention before checkout' }
  }

  const idempotencyKey = getOrderIdempotencyKey(lines)

  emit('creating-order')
  let order: Order
  try {
    order = await createOrder(check.items, idempotencyKey)
  } catch (e) {
    const err = normalizeError(e)
    if (err.status === 0 || err.status >= 500) {
      // Ambiguous: the request may have reached the backend. Keep the
      // idempotency key + cart so a retry resolves to the same order.
      return {
        stage: 'order-unknown',
        error: 'We could not confirm your order. Check "My orders" or retry — you will not be charged twice.',
      }
    }
    return { stage: 'idle', error: err.message }
  }

  // Order creation is established — the idempotency key has done its job.
  clearOrderIdempotencyKey()

  const method: PaymentMethod = deps.paymentMethod ?? 'UPI'
  emit('initiating-payment')
  let paymentId: string
  let simulated = false
  let initialStatus: string | undefined
  try {
    const payment = await initiatePayment({
      orderId: order.id,
      paymentMethod: method,
      // Deterministic key: retries of THIS order's payment are idempotent.
      idempotencyKey: `checkout-${order.id}`,
    })
    paymentId = payment.id
    simulated = payment.simulated
    initialStatus = payment.status
  } catch (e) {
    const err = normalizeError(e)
    return {
      stage: 'done',
      order,
      error: `Order ${order.id.slice(0, 8)} created, but payment could not be started: ${err.message}. You can retry payment from the order page.`,
    }
  }

  // COD resolves at initiation — there is no provider to verify against.
  // The payment stays PENDING (cash on delivery) while the order is
  // already CONFIRMED.
  if (method === 'COD') {
    return { stage: 'done', order, paymentId, paymentStatus: initialStatus ?? 'PENDING', simulated }
  }

  emit('verifying-payment')
  try {
    const verified = await verifyPayment(paymentId)
    return {
      stage: 'done',
      order,
      paymentId,
      paymentStatus: verified.status,
      simulated,
    }
  } catch (e) {
    const err = normalizeError(e)
    return {
      stage: 'done',
      order,
      paymentId,
      simulated,
      error: `Payment status could not be confirmed (${err.message}). Check the order page for the latest status.`,
    }
  }
}

// Retry (or first-time) payment for an existing payable order — used by the
// order detail page when an order sits in PAYMENT_PENDING / PAYMENT_FAILED.
// The deterministic idempotency key makes repeat calls safe.
export async function payExistingOrder(orderId: string): Promise<{
  paymentStatus: string
  simulated: boolean
  error?: string
}> {
  const payment = await initiatePayment({
    orderId,
    idempotencyKey: `checkout-${orderId}`,
  })
  const verified = await verifyPayment(payment.id)
  return { paymentStatus: verified.status, simulated: payment.simulated || verified.simulated }
}

// "Pay now" for a COD order: switches the pending cash payment to an
// online (UPI/provider) payment. payment-service supersedes the COD row
// and the order is already CONFIRMED, so a SUCCESS outcome is a no-op
// there. Deterministic key keeps retries idempotent.
export async function payCodOrderOnline(orderId: string): Promise<{
  paymentStatus: string
  simulated: boolean
  error?: string
}> {
  const payment = await initiatePayment({
    orderId,
    paymentMethod: 'UPI',
    idempotencyKey: `checkout-${orderId}-online`,
  })
  const verified = await verifyPayment(payment.id)
  return { paymentStatus: verified.status, simulated: payment.simulated || verified.simulated }
}
