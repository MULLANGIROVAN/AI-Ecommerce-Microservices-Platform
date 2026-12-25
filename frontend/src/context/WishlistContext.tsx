import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Product } from '@/types'
import { useAuth } from '@/context/AuthContext'
import {
  addWishlistItem,
  clearWishlist as apiClearWishlist,
  getWishlist,
  removeWishlistItem,
} from '@/services/wishlist'

interface WishlistState {
  items: Product[]
  count: number
  // True when the wishlist hit the 25-item cap — UI should disable adds.
  full: boolean
  has: (productId: number) => boolean
  toggle: (product: Product) => void
  remove: (productId: number) => void
  clear: () => void
  loading: boolean
  // Transient toast message (e.g. wishlist-full notice); null when hidden.
  notice: string | null
  dismissNotice: () => void
}

const WishlistContext = createContext<WishlistState | null>(null)
// Guest wishlists stay in localStorage (no account to key a server
// wishlist by) — same pattern as the guest cart.
const GUEST_KEY = 'ecom.wishlist.guest'

function readGuestItems(): Product[] {
  try {
    return JSON.parse(localStorage.getItem(GUEST_KEY) ?? '[]') as Product[]
  } catch {
    return []
  }
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useAuth()
  const [serverItems, setServerItems] = useState<Product[]>([])
  const [guestItems, setGuestItems] = useState<Product[]>(readGuestItems)
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const syncedFor = useRef<string | null>(null)

  // Auto-dismiss the toast after a few seconds.
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 3500)
    return () => clearTimeout(t)
  }, [notice])

  const items = isAuthenticated ? serverItems : guestItems

  // Persist the guest wishlist locally — only meaningful while signed out.
  useEffect(() => {
    if (!isAuthenticated) {
      localStorage.setItem(GUEST_KEY, JSON.stringify(guestItems))
    }
  }, [isAuthenticated, guestItems])

  // Load the server wishlist once per signed-in user.
  useEffect(() => {
    if (!isAuthenticated || !user) {
      syncedFor.current = null
      setServerItems([])
      return
    }
    if (syncedFor.current === user.email) return
    syncedFor.current = user.email
    let cancelled = false
    setLoading(true)
    getWishlist()
      .then((rows) => {
        if (cancelled) return
        setServerItems(
          rows
            .filter((r): r is { productId: number; product: Product } => r.product != null)
            .map((r) => r.product),
        )
      })
      .catch(() => {
        if (!cancelled) setServerItems([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [isAuthenticated, user])

  const has = useCallback(
    (productId: number) => items.some((p) => p.id === productId),
    [items],
  )

  const toggle = useCallback(
    (product: Product) => {
      const wishlisted = items.some((p) => p.id === product.id)
      // 25-item cap — removing is always allowed, adding shows a notice.
      if (!wishlisted && items.length >= 25) {
        setNotice('Only 25 products can be in a wishlist')
        return
      }
      if (isAuthenticated) {
        // Optimistic update; the API call is idempotent either way.
        setServerItems((prev) =>
          wishlisted ? prev.filter((p) => p.id !== product.id) : [...prev, product],
        )
        const call = wishlisted
          ? removeWishlistItem(product.id)
          : addWishlistItem(product.id)
        call.catch((e) => {
          const status = (e as { response?: { status?: number } })?.response?.status
          if (status === 409) {
            setNotice('Only 25 products can be in a wishlist')
          }
          // Roll back on failure by reloading server truth.
          getWishlist()
            .then((rows) =>
              setServerItems(
                rows
                  .filter((r): r is { productId: number; product: Product } => r.product != null)
                  .map((r) => r.product),
              ),
            )
            .catch(() => {})
        })
      } else {
        setGuestItems((prev) =>
          wishlisted ? prev.filter((p) => p.id !== product.id) : [...prev, product],
        )
      }
    },
    [isAuthenticated, items],
  )

  const remove = useCallback(
    (productId: number) => {
      if (isAuthenticated) {
        setServerItems((prev) => prev.filter((p) => p.id !== productId))
        removeWishlistItem(productId).catch(() => {})
      } else {
        setGuestItems((prev) => prev.filter((p) => p.id !== productId))
      }
    },
    [isAuthenticated],
  )

  const clear = useCallback(() => {
    if (isAuthenticated) {
      setServerItems([])
      apiClearWishlist().catch(() => {})
    } else {
      setGuestItems([])
    }
  }, [isAuthenticated])

  const value = useMemo<WishlistState>(
    () => ({
      items, count: items.length, full: items.length >= 25,
      has, toggle, remove, clear, loading,
      notice, dismissNotice: () => setNotice(null),
    }),
    [items, has, toggle, remove, clear, loading, notice],
  )

  return (
    <WishlistContext.Provider value={value}>
      {children}
      {notice && (
        <div className="fixed bottom-6 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full bg-ink-900 px-5 py-2.5 text-sm font-medium text-white shadow-xl">
          <span className="h-2 w-2 rounded-full bg-red-400" />
          {notice}
        </div>
      )}
    </WishlistContext.Provider>
  )
}

export function useWishlist(): WishlistState {
  const ctx = useContext(WishlistContext)
  if (!ctx) throw new Error('useWishlist must be used inside WishlistProvider')
  return ctx
}
