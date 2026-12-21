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
  createdAt?: string
}

export interface PagedResponse<T> {
  content: T[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export interface UserProfile {
  email: string
  firstName?: string
  lastName?: string
  phone?: string
}

export type OrderStatus =
  | 'PENDING'
  | 'PAYMENT_PENDING'
  | 'PAYMENT_FAILED'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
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

export interface RecommendationList {
  algorithm: string
  scope: 'catalog' | 'user' | 'global'
  items: RecommendationItem[]
}
