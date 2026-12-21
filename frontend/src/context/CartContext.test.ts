import { describe, it, expect } from 'vitest'
import { cartTotals, type CartLine } from './CartContext'
import type { Product } from '@/types'

const product = (id: number, price: number): Product => ({
  id, name: `P${id}`, price, stockQuantity: 10, category: 'Test',
})

const line = (id: number, price: number, quantity: number): CartLine => ({
  product: product(id, price), quantity,
})

describe('cartTotals', () => {
  it('sums quantities and price*quantity', () => {
    const t = cartTotals([line(1, 100, 2), line(2, 50, 3)])
    expect(t.count).toBe(5)
    expect(t.subtotal).toBe(350)
  })

  it('handles empty cart', () => {
    expect(cartTotals([])).toEqual({ count: 0, subtotal: 0 })
  })
})
