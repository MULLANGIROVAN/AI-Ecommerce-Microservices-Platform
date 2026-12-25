import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, ShoppingBag, Trash2 } from 'lucide-react'
import { useWishlist } from '@/context/WishlistContext'
import { ProductCard } from '@/components/common/ProductCard'
import { SectionHeading } from '@/components/common/SectionHeading'

export function WishlistPage() {
  const { items, loading, clear } = useWishlist()
  const [confirming, setConfirming] = useState(false)

  const onClear = () => {
    if (confirming) {
      clear()
      setConfirming(false)
    } else {
      setConfirming(true)
      setTimeout(() => setConfirming(false), 3000)
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex items-start justify-between gap-4">
        <SectionHeading
          title="My Wishlist"
          subtitle={items.length > 0 ? `${items.length} saved item${items.length === 1 ? '' : 's'}` : undefined}
        />
        {items.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className={
              confirming
                ? 'shrink-0 rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700'
                : 'flex shrink-0 items-center gap-1.5 rounded-full border border-ink-300 px-4 py-2 text-sm font-medium text-ink-600 transition hover:border-red-300 hover:text-red-600'
            }
          >
            <Trash2 className="h-4 w-4" />
            {confirming ? 'Confirm clear?' : 'Clear wishlist'}
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl bg-ink-100" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-ink-300 bg-white/60 py-20 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-red-50">
            <Heart className="h-7 w-7 text-red-400" />
          </span>
          <h2 className="text-lg font-bold text-ink-900">Your wishlist is empty</h2>
          <p className="max-w-sm text-sm text-ink-500">
            Tap the heart on any product to save it here for later.
          </p>
          <Link
            to="/products"
            className="mt-2 inline-flex items-center gap-2 rounded-full bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
          >
            <ShoppingBag className="h-4 w-4" /> Browse products
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  )
}
