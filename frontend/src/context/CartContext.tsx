import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Product } from '@/types'
import { useAuth } from '@/context/AuthContext'

export interface CartLine {
  product: Product
  quantity: number
}

interface CartState {
  lines: CartLine[]
  count: number
  subtotal: number
  addItem: (product: Product, quantity?: number) => void
  removeItem: (productId: number) => void
  setQuantity: (productId: number, quantity: number) => void
  clear: () => void
}

// Pure totals — display math only; the backend re-prices everything
// authoritatively at order time.
export function cartTotals(lines: CartLine[]): { count: number; subtotal: number } {
  return {
    count: lines.reduce((sum, l) => sum + l.quantity, 0),
    subtotal: lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0),
  }
}

const CartContext = createContext<CartState | null>(null)
const STORAGE_KEY = 'ecom.cart'

function readLines(key: string): CartLine[] {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '[]') as CartLine[]
  } catch {
    return []
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  // Cart is per-account: each signed-in user (and guests, shared) gets an
  // isolated localStorage bucket so accounts on the same browser never
  // see each other's items.
  const storageKey = `${STORAGE_KEY}.${user?.email ?? 'guest'}`
  const [lines, setLines] = useState<CartLine[]>(() => readLines(storageKey))
  const loadedKey = useRef(storageKey)

  // Account switch (login/logout/different user): swap to that account's
  // saved cart instead of leaking the previous user's items.
  useEffect(() => {
    if (loadedKey.current !== storageKey) {
      loadedKey.current = storageKey
      setLines(readLines(storageKey))
    }
  }, [storageKey])

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(lines))
  }, [lines, storageKey])

  const addItem = useCallback((product: Product, quantity = 1) => {
    setLines((prev) => {
      const existing = prev.find((l) => l.product.id === product.id)
      if (existing) {
        return prev.map((l) =>
          l.product.id === product.id ? { ...l, quantity: l.quantity + quantity } : l,
        )
      }
      return [...prev, { product, quantity }]
    })
  }, [])

  const removeItem = useCallback((productId: number) => {
    setLines((prev) => prev.filter((l) => l.product.id !== productId))
  }, [])

  const setQuantity = useCallback((productId: number, quantity: number) => {
    setLines((prev) =>
      quantity <= 0
        ? prev.filter((l) => l.product.id !== productId)
        : prev.map((l) => (l.product.id === productId ? { ...l, quantity } : l)),
    )
  }, [])

  const clear = useCallback(() => setLines([]), [])

  const value = useMemo<CartState>(() => {
    const { count, subtotal } = cartTotals(lines)
    return { lines, count, subtotal, addItem, removeItem, setQuantity, clear }
  }, [lines, addItem, removeItem, setQuantity, clear])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartState {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside CartProvider')
  return ctx
}
