// Shared API contract types. These mirror the backend DTOs — keep them in
// sync with the microservice responses (see each service's dto/ folder).

export interface Product {
  id: number
  name: string
  description?: string
  price: number
  stockQuantity: number
  category: string
  imageUrl?: string
  // Denormalized review aggregate — null/0 until the product has reviews.
  ratingAvg?: number | null
  ratingCount?: number
  createdAt?: string
}

// Product Service review DTO (verified against ReviewResponse).
export interface ProductReview {
  id: number
  productId: number
  userEmail: string
  rating: number
  comment?: string | null
  createdAt: string
}

export interface PagedResponse<T> {
  content: T[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

// User Service profile DTO (verified against user.service.js toProfileResponse).
// `email` and the private fields are only returned for the owner (or ADMIN);
// there are no firstName/lastName fields — the backend stores `fullName`.
export interface UserProfile {
  id: string
  fullName: string
  imageUrl?: string | null
  city?: string | null
  country?: string | null
  createdAt?: string
  // Private fields (owner-only responses):
  email?: string
  phone?: string | null
  address?: string | null
  state?: string | null
  postalCode?: string | null
  updatedAt?: string
}

// Writable profile fields — mirrors PROFILE_FIELDS in user.service.js.
// Email/role are never accepted from the client.
export interface ProfileRequest {
  fullName: string
  phone?: string
  address?: string
  city?: string
  state?: string
  country?: string
  postalCode?: string
  imageUrl?: string
}

export type OrderStatus =
  | 'PENDING'
  | 'PAYMENT_PENDING'
  | 'PAYMENT_FAILED'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCEL_REQUESTED'
  | 'CANCELLED'

export interface OrderItem {
  productId: number
  productName: string
  unitPrice: number
  quantity: number
  subtotal: number
}

export interface Order {
  id: string
  userEmail: string
  status: OrderStatus
  totalAmount: number
  createdAt: string
  updatedAt: string
  // Milestone timestamps stamped by order-service on first transition —
  // null until the order reaches that state (older orders lack them).
  confirmedAt?: string | null
  shippedAt?: string | null
  deliveredAt?: string | null
  cancelledAt?: string | null
  // Set only while status === 'CANCEL_REQUESTED': the status the order
  // returns to if the admin rejects the request.
  statusBeforeCancelRequest?: OrderStatus | null
  items: OrderItem[]
}

// Mirrors payment-service toResponse() — the authoritative payment record.
export type PaymentStatus =
  | 'INITIATED'
  | 'PENDING'
  | 'SUCCESS'
  | 'FAILED'
  | 'REFUND_PENDING'
  | 'REFUNDED'

export interface Payment {
  id: string
  orderId: string
  userEmail: string
  amount: number
  currency: string
  paymentMethod?: string | null
  provider: string
  providerOrderId?: string | null
  providerPaymentId?: string | null
  status: PaymentStatus
  failureReason?: string | null
  refundAmount?: number | null
  refundedAmount?: number | null
  createdAt: string
  updatedAt: string
  simulated: boolean
}

export interface AuthTokens {
  token: string
}

export interface ApiErrorBody {
  status?: number
  error?: string
  message?: string
}

// AI Recommendation Service contract (verified against schemas.py):
//   {algorithm, scope: 'catalog'|'user'|'global',
//    items: [{product_id, name, category, price, score, reason}]}
// NOTE: snake_case fields and partial product data — items are hydrated
// into full Product objects via product-service before rendering.
export interface RecommendationItem {
  product_id: number
  name: string | null
  category: string | null
  price: number | null
  score: number
  reason: string
}

// Notification Service DTO (verified against schemas.py NotificationOut).
// NOTE: snake_case on the wire — services/notifications.ts maps to this.
// `status` is DELIVERY status (PENDING/PROCESSING/SENT/FAILED), NOT a
// read/unread flag — the backend has no read-tracking.
export type NotificationStatus = 'PENDING' | 'PROCESSING' | 'SENT' | 'FAILED'
export type NotificationChannel = 'EMAIL' | 'SMS' | 'PUSH' | 'IN_APP'
export type NotificationType =
  | 'ORDER_CONFIRMATION' | 'PAYMENT_SUCCESS' | 'PAYMENT_FAILED'
  | 'ORDER_CANCELLED' | 'SHIPPING_UPDATE' | 'DELIVERY_CONFIRMATION'
  | 'REFUND_CONFIRMATION' | 'GENERIC'

export interface AppNotification {
  id: string
  userEmail: string
  orderId: string | null
  paymentId: string | null
  type: NotificationType
  channel: NotificationChannel
  subject: string
  message: string
  status: NotificationStatus
  retryCount: number
  errorMessage: string | null
  createdAt: string
  updatedAt: string
  sentAt: string | null
}

export interface NotificationPage {
  content: AppNotification[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export interface RecommendationList {
  algorithm: string
  scope: 'catalog' | 'user' | 'global'
  items: RecommendationItem[]
}
