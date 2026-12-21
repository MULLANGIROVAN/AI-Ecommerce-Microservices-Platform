import { describe, it, expect, beforeEach, vi } from 'vitest'
import { getOrderIdempotencyKey, clearOrderIdempotencyKey } from './checkout'
import type { CartLine } from '@/context/CartContext'
import type { Product } from '@/types'

// Minimal sessionStorage stub for the node test environment.
const store = new Map<string, string>()
vi.stubGlobal('sessionStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
})

const line = (id: number, quantity: number): CartLine => ({
  product: { id, name: `P${id}`, price: 10, stockQuantity: 5, category: 'T' } as Product,
  quantity,
})

beforeEach(() => { store.clear(); clearOrderIdempotencyKey() })

describe('getOrderIdempotencyKey', () => {
  it('generates a UUID key', () => {
    const key = getOrderIdempotencyKey([line(1, 1)])
    expect(key).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('reuses the same key for the same cart (retry-safe)', () => {
    const a = getOrderIdempotencyKey([line(1, 2), line(2, 1)])
    const b = getOrderIdempotencyKey([line(2, 1), line(1, 2)]) // order-insensitive
    expect(b).toBe(a)
  })

  it('generates a new key when the cart changes', () => {
    const a = getOrderIdempotencyKey([line(1, 1)])
    const b = getOrderIdempotencyKey([line(1, 2)])
    expect(b).not.toBe(a)
  })

  it('generates a new key after clearOrderIdempotencyKey', () => {
    const a = getOrderIdempotencyKey([line(1, 1)])
    clearOrderIdempotencyKey()
    expect(getOrderIdempotencyKey([line(1, 1)])).not.toBe(a)
  })
})
