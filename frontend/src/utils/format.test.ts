import { describe, it, expect } from 'vitest'
import { formatPrice, formatDate } from './format'

describe('formatPrice', () => {
  it('formats INR without decimals', () => {
    expect(formatPrice(12999)).toContain('12,999')
    expect(formatPrice(0)).toContain('0')
  })
})

describe('formatDate', () => {
  it('formats ISO dates', () => {
    expect(formatDate('2026-12-21T09:45:04Z')).toMatch(/21 Dec 2026/)
  })
})
