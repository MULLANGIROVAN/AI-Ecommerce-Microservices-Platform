import api from './api'
import type { Order, OrderStatus, PagedResponse } from '@/types'

// Order Service admin contract (verified against OrderController):
//   GET   /api/orders?page&size&sort&direction -> Page<Order> (ADMIN only)
//   PATCH /api/orders/{uuid}/status {status}   -> Order (ADMIN only;
//          transitions validated by the backend state machine)
//   PATCH /api/orders/{uuid}/cancel            -> 204 (owner or ADMIN)
// Customer cancellation stays in services/orders.ts — this module is
// admin-scoped only.

export async function getAllOrders(
  page = 0,
  size = 10,
  sort = 'createdAt,desc',
): Promise<PagedResponse<Order>> {
  const res = await api.get<PagedResponse<Order>>('/api/orders', {
    params: { page, size, sort },
  })
  return res.data
}

export async function updateOrderStatus(id: string, status: OrderStatus): Promise<Order> {
  const res = await api.patch<Order>(`/api/orders/${id}/status`, { status })
  return res.data
}

// Admin-approved cancellation flow: approve refunds the successful
// payment + releases stock + cancels; reject restores the prior status.
export async function approveCancelOrder(id: string): Promise<Order> {
  const res = await api.post<Order>(`/api/orders/${id}/approve-cancel`)
  return res.data
}

export async function rejectCancelOrder(id: string, reason?: string): Promise<Order> {
  const res = await api.post<Order>(`/api/orders/${id}/reject-cancel`, { reason: reason ?? null })
  return res.data
}

// Transitions an admin may legitimately trigger from each state, mirroring
// the backend state machine. Terminal states offer nothing.
export const ADMIN_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['PAYMENT_PENDING', 'CANCELLED'],
  PAYMENT_PENDING: ['CONFIRMED', 'PAYMENT_FAILED', 'CANCELLED'],
  PAYMENT_FAILED: ['PAYMENT_PENDING', 'CANCELLED'],
  CONFIRMED: ['PROCESSING'],
  PROCESSING: ['SHIPPED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  // Resolved only via approve/reject-cancel — no manual transitions.
  CANCEL_REQUESTED: [],
  CANCELLED: [],
}
