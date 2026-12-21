import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Product } from '@/types'
import { useAuth } from '@/context/AuthContext'
import {
  addCartItem,
  clearCart as apiClearCart,
  getCart,
  removeCartItem,
  setCartItemQuantity,
} from '@/services/cart'

export interface CartLine {
  product: Product
  quantity: number
}

interface CartState {
  lines: CartLine[]
  count: number
  subtotal: number
  // True while the server cart is being fetched for a signed-in user.
  loading: boolean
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
// Guest carts stay in localStorage (no account to key a server cart by).
// Signed-in users' carts live in cart-service, keyed by their JWT subject.
const GUEST_KEY = 'ecom.cart.guest'

function readGuestLines(): CartLine[] {
  try {
    return JSON.parse(localStorage.getItem(GUEST_KEY) ?? '[]') as CartLine[]
  } catch {
    return []
  }
}

function guestUpsert(prev: CartLine[], product: Product, quantity: number): CartLine[] {
  const existing = prev.find((l) => l.product.id === product.id)
  if (existing) {
    return prev.map((l) =>
      l.product.id === product.id ? { ...l, quantity: l.quantity + quantity } : l,
    )
  }
  return [...prev, { product, quantity }]
}

// Map a cart-service response into CartLine[], dropping lines whose
// product no longer exists (product: null).
function toLines(items: { productId: number; quantity: number; product: Product | null }[]): CartLine[] {
  return items
    .filter((i): i is { productId: number; quantity: number; product: Product } => i.product != null)
    .map((i) => ({ product: i.product, quantity: i.quantity }))
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth()
  const [serverLines, setServerLines] = useState<CartLine[]>([])
  const [guestLines, setGuestLines] = useState<CartLine[]>(readGuestLines)
  const [loading, setLoading] = useState(false)
  const syncedFor = useRef<string | null>(null)

  const lines = isAuthenticated ? serverLines : guestLines

  // Persist the guest cart locally — only meaningful while signed out.
  useEffect(() => {
    if (!isAuthenticated) {
      localStorage.setItem(GUEST_KEY, JSON.stringify(guestLines))
    }
  }, [guestLines, isAuthenticated])

  // Signed-in: load the server cart once per account. A non-empty guest
  // cart is merged in first (additive upsert), then discarded.
  useEffect(() => {
    if (!isAuthenticated || !user || syncedFor.current === user.email) return
    syncedFor.current = user.email
    let cancelled = false

    ;(async () => {
      setLoading(true)
      // Never show a previous account's lines while this cart loads.
      setServerLines([])
      try {
        const guest = readGuestLines()
        for (const line of guest) {
          await addCartItem(line.product.id, line.quantity).catch(() => {})
        }
        if (guest.length) {
          localStorage.removeItem(GUEST_KEY)
          setGuestLines([])
        }
        const cart = await getCart()
        if (!cancelled) setServerLines(toLines(cart.items))
      } catch (err) {
        console.error('Failed to load cart:', err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [isAuthenticated, user])

  // On logout / account switch back to guest, server lines are dropped —
  // the next sign-in reloads that account's cart fresh.
  useEffect(() => {
    if (!isAuthenticated) {
      syncedFor.current = null
      setServerLines([])
      setLoading(false)
    }
  }, [isAuthenticated])

  const resync = useCallback(async () => {
    try {
      const cart = await getCart()
      setServerLines(toLines(cart.items))
    } catch {
      /* keep current lines on transient failure */
    }
  }, [])

  const addItem = useCallback(
    (product: Product, quantity = 1) => {
      if (!isAuthenticated) {
        setGuestLines((prev) => guestUpsert(prev, product, quantity))
        return
      }
      // Optimistic update, then reconcile with the server response.
      setServerLines((prev) => guestUpsert(prev, product, quantity))
      addCartItem(product.id, quantity)
        .then((item) => {
          if (item.product) {
            setServerLines((prev) =>
              prev.map((l) => (l.product.id === item.productId ? { product: item.product as Product, quantity: item.quantity } : l)),
            )
          }
        })
        .catch((err) => {
          console.error('Failed to add cart item:', err)
          void resync()
        })
    },
    [isAuthenticated, resync],
  )

  const removeItem = useCallback(
    (productId: number) => {
      if (!isAuthenticated) {
        setGuestLines((prev) => prev.filter((l) => l.product.id !== productId))
        return
      }
      setServerLines((prev) => prev.filter((l) => l.product.id !== productId))
      removeCartItem(productId)
        .catch((err) => {
          console.error('Failed to remove cart item:', err)
          void resync()
        })
    },
    [isAuthenticated, resync],
  )

  const setQuantity = useCallback(
    (productId: number, quantity: number) => {
      if (!isAuthenticated) {
        setGuestLines((prev) =>
          quantity <= 0
            ? prev.filter((l) => l.product.id !== productId)
            : prev.map((l) => (l.product.id === productId ? { ...l, quantity } : l)),
        )
        return
      }
      setServerLines((prev) =>
        quantity <= 0
          ? prev.filter((l) => l.product.id !== productId)
          : prev.map((l) => (l.product.id === productId ? { ...l, quantity } : l)),
      )
      setCartItemQuantity(productId, quantity)
        .then((item) => {
          if (item == null) return // 204 — line deleted server-side
          setServerLines((prev) =>
            prev.map((l) => (l.product.id === productId ? { ...l, quantity: item.quantity } : l)),
          )
        })
        .catch((err) => {
          console.error('Failed to update cart quantity:', err)
          void resync()
        })
    },
    [isAuthenticated, resync],
  )

  const clear = useCallback(() => {
    if (!isAuthenticated) {
      setGuestLines([])
      return
    }
    setServerLines([])
    apiClearCart().catch((err) => {
      console.error('Failed to clear cart:', err)
      void resync()
    })
  }, [isAuthenticated, resync])

  const value = useMemo<CartState>(() => {
    const { count, subtotal } = cartTotals(lines)
    return { lines, count, subtotal, loading, addItem, removeItem, setQuantity, clear }
  }, [lines, loading, addItem, removeItem, setQuantity, clear])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartState {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside CartProvider')
  return ctx
}
