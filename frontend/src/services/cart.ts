import api from './api'
import type { Product } from '@/types'

// Cart Service contract (verified against cart-service routes):
//   GET    /api/cart                  -> {items, count, subtotal} (JWT)
//   POST   /api/cart/items {productId, quantity?} -> CartItem (201)
//   PUT    /api/cart/items/{productId} {quantity}  -> CartItem | 204
//   DELETE /api/cart/items/{productId}            -> 204
//   DELETE /api/cart                            -> 204
// Cart identity is the verified JWT subject — never sent by the client.

export interface CartApiItem {
  productId: number
  quantity: number
  // null when the product no longer exists in product-service.
  product: Product | null
}

export interface CartResponse {
  items: CartApiItem[]
  count: number
  subtotal: number
}

export async function getCart(): Promise<CartResponse> {
  const res = await api.get<CartResponse>('/api/cart')
  return res.data
}

export async function addCartItem(productId: number, quantity = 1): Promise<CartApiItem> {
  const res = await api.post<CartApiItem>('/api/cart/items', { productId, quantity })
  return res.data
}

// quantity <= 0 deletes the line server-side (204, no body).
export async function setCartItemQuantity(productId: number, quantity: number): Promise<CartApiItem | null> {
  const res = await api.put<CartApiItem | ''>(`/api/cart/items/${productId}`, { quantity })
  return res.status === 204 ? null : (res.data as CartApiItem)
}

export async function removeCartItem(productId: number): Promise<void> {
  await api.delete(`/api/cart/items/${productId}`)
}

export async function clearCart(): Promise<void> {
  await api.delete('/api/cart')
}
