import api from './api'
import type { Product } from '@/types'

// Wishlist API (cart-service, JWT required):
//   GET    /api/wishlist              -> {items:[{productId, product|null}]}
//   POST   /api/wishlist/items {productId} -> item (201 new / 200 existing)
//   DELETE /api/wishlist/items/{productId} -> 204
// Identity is the verified JWT subject — never sent by the client.

export interface WishlistItem {
  productId: number
  product: Product | null
}

export async function getWishlist(): Promise<WishlistItem[]> {
  const res = await api.get<{ items: WishlistItem[] }>('/api/wishlist')
  return res.data.items
}

export async function addWishlistItem(productId: number): Promise<void> {
  await api.post('/api/wishlist/items', { productId })
}

export async function removeWishlistItem(productId: number): Promise<void> {
  await api.delete(`/api/wishlist/items/${productId}`)
}

export async function clearWishlist(): Promise<void> {
  await api.delete('/api/wishlist')
}
