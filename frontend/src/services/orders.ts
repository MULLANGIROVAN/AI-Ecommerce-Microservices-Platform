import api from './api'
import type { Order } from '@/types'

// Order Service contract (verified against OrderController/DTOs):
//   POST /api/orders {items:[{productId,quantity}]} + Idempotency-Key header
//       -> 201 OrderResponse. Identity, prices and stock are server-side only;
//       the request carries NO address/contact fields (backend doesn't accept them).
//   GET  /api/orders/my-orders -> Order[] (unpaginated, owner-scoped)
//   GET  /api/orders/{uuid}    -> Order | 404 | 403 (owner or ADMIN only)
//   PATCH /api/orders/{uuid}/cancel -> 204 (owner, eligible statuses only)
//   POST  /api/orders/{uuid}/cancel-request -> Order (owner; CONFIRMED/
//          PROCESSING only — parks the order in CANCEL_REQUESTED until
//          an admin approves (refund + cancel) or rejects)
//   GET  /api/orders           -> Page<Order> (ADMIN only — not used by UI)
// Statuses: PENDING, PAYMENT_PENDING, PAYMENT_FAILED, CONFIRMED, PROCESSING,
//           SHIPPED, DELIVERED, CANCEL_REQUESTED, CANCELLED.

export interface OrderItemInput {
  productId: number
  quantity: number
}

export async function createOrder(
  items: OrderItemInput[],
  idempotencyKey: string,
): Promise<Order> {
  const res = await api.post<Order>(
    '/api/orders',
    { items },
    { headers: { 'Idempotency-Key': idempotencyKey } },
  )
  return res.data
}

export async function getMyOrders(): Promise<Order[]> {
  const res = await api.get<Order[]>('/api/orders/my-orders')
  return res.data
}

export async function getOrder(id: string): Promise<Order | null> {
  try {
    const res = await api.get<Order>(`/api/orders/${id}`)
    return res.data
  } catch (e) {
    const status = (e as { response?: { status?: number } }).response?.status
    if (status === 404 || status === 403) return null
    throw e
  }
}

export async function cancelOrder(id: string): Promise<void> {
  await api.patch(`/api/orders/${id}/cancel`)
}

// Request admin-approved cancellation (paid orders before shipping).
export async function requestCancelOrder(id: string): Promise<Order> {
  const res = await api.post<Order>(`/api/orders/${id}/cancel-request`)
  return res.data
}

// Statuses the backend state machine allows a customer to cancel from:
// PENDING, PAYMENT_PENDING, PAYMENT_FAILED -> CANCELLED.
export const CUSTOMER_CANCELLABLE = new Set(['PENDING', 'PAYMENT_PENDING', 'PAYMENT_FAILED'])
