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

export interface Payment {
  id: string
  orderId: string
  amount: number
  currency: string
  status: 'INITIATED' | 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUND_PENDING' | 'REFUNDED'
  paymentMethod?: string
  provider: string
  simulated: boolean
  createdAt: string
}

export interface AuthTokens {
  token: string
}

export interface ApiErrorBody {
  status?: number
  error?: string
  message?: string
}
