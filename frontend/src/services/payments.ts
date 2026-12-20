import api from './api'
import type { Payment } from '@/types'

// Payment Service contract (verified against payment.routes.js +
// payment.service.js):
//   POST /api/payments/initiate {orderId, paymentMethod?, idempotencyKey?}
//       + Idempotency-Key header -> 201 Payment. Amount is ALWAYS taken from
//       order-service — the client cannot influence it. One active payment
//       per order; replays with the same key return the same payment.
//   POST /api/payments/{id}/verify -> Payment. Asks the PROVIDER for ground
//       truth — client success flags are never trusted. Mock provider returns
//       SUCCESS by default (MOCK_PAYMENT_OUTCOME env controls it).
//   GET  /api/payments/my-payments?page&size -> {content,totalElements,...}
//   GET  /api/payments/{id} -> Payment | 404 | 403
// Payment statuses: INITIATED, PENDING, SUCCESS, FAILED, REFUND_PENDING, REFUNDED.

export interface InitiatePaymentInput {
  orderId: string
  paymentMethod?: string
  idempotencyKey?: string
}

export async function initiatePayment(input: InitiatePaymentInput): Promise<Payment> {
  const res = await api.post<Payment>('/api/payments/initiate', input, {
    headers: input.idempotencyKey ? { 'Idempotency-Key': input.idempotencyKey } : {},
  })
  return res.data
}

export async function verifyPayment(id: string): Promise<Payment> {
  const res = await api.post<Payment>(`/api/payments/${id}/verify`)
  return res.data
}

export async function getPayment(id: string): Promise<Payment | null> {
  try {
    const res = await api.get<Payment>(`/api/payments/${id}`)
    return res.data
  } catch (e) {
    const status = (e as { response?: { status?: number } }).response?.status
    if (status === 404 || status === 403) return null
    throw e
  }
}

export interface PaymentPage {
  content: Payment[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export async function getMyPayments(page = 0, size = 50): Promise<PaymentPage> {
  const res = await api.get<PaymentPage>('/api/payments/my-payments', {
    params: { page, size },
  })
  return res.data
}
