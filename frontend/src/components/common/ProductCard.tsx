import { Link } from 'react-router-dom'
import { Plus, Check, Heart } from 'lucide-react'
import { useState } from 'react'
import type { Product } from '@/types'
import { useCart } from '@/context/CartContext'
import { useWishlist } from '@/context/WishlistContext'
import { StarRating } from '@/components/common/StarRating'
import { formatPrice } from '@/utils/format'
import { cn } from '@/lib/utils'

interface ProductCardProps {
  product: Product
  className?: string
}

export function ProductCard({ product, className }: ProductCardProps) {
  const { addItem } = useCart()
  const { has, toggle, full } = useWishlist()
  const [added, setAdded] = useState(false)
  const outOfStock = product.stockQuantity <= 0
  const wishlisted = has(product.id)
  const wishlistFull = full && !wishlisted

  const onWishlist = (e: React.MouseEvent) => {
    e.preventDefault()
    toggle(product)
  }

  const onAdd = (e: React.MouseEvent) => {
    e.preventDefault()
    if (outOfStock) return
    addItem(product)
    setAdded(true)
    setTimeout(() => setAdded(false), 1200)
  }

  return (
    <Link
      to={`/products/${product.id}`}
      className={cn(
        'group flex flex-col overflow-hidden rounded-2xl border border-ink-200/80 bg-white shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-brand-300 hover:shadow-xl hover:shadow-brand-900/10',
        className,
      )}
    >
      <div className="relative aspect-square overflow-hidden bg-ink-100">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-ink-300 text-sm">No image</div>
        )}
        {outOfStock && (
          <span className="absolute left-3 top-3 rounded-full bg-ink-900/80 px-2.5 py-1 text-xs font-medium text-white">
            Out of stock
          </span>
        )}
        {!outOfStock && product.stockQuantity <= 10 && (
          <span className="absolute left-3 top-3 rounded-full bg-amber-500 px-2.5 py-1 text-xs font-semibold text-white">
            Only {product.stockQuantity} left
          </span>
        )}
        <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-ink-700 backdrop-blur">
          {product.category}
        </span>
        <button
          type="button"
          onClick={onWishlist}
          aria-label={wishlisted ? `Remove ${product.name} from wishlist` : wishlistFull ? 'Wishlist is full (25 items max)' : `Add ${product.name} to wishlist`}
          aria-pressed={wishlisted}
          title={wishlistFull ? 'Wishlist is full (25 items max)' : undefined}
          className={cn(
            'absolute right-3 top-12 flex h-9 w-9 items-center justify-center rounded-full shadow-sm backdrop-blur transition-all active:scale-90',
            wishlisted ? 'bg-red-500 text-white' : wishlistFull ? 'cursor-not-allowed bg-white/60 text-ink-300' : 'bg-white/90 text-ink-500 hover:text-red-500',
          )}
        >
          <Heart className={cn('h-4 w-4', wishlisted && 'fill-current')} />
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-1 p-4">
        <h3 className="line-clamp-2 text-sm font-semibold text-ink-900 group-hover:text-brand-700">
          {product.name}
        </h3>
        {product.description && (
          <p className="line-clamp-2 text-xs text-ink-500">{product.description}</p>
        )}
        {(product.ratingCount ?? 0) > 0 && product.ratingAvg != null && (
          <div className="flex items-center gap-1.5 pt-1">
            <StarRating rating={Number(product.ratingAvg)} starClassName="h-3.5 w-3.5" />
            <span className="text-xs font-medium text-ink-600">{Number(product.ratingAvg).toFixed(1)}</span>
            <span className="text-xs text-ink-400">({product.ratingCount})</span>
          </div>
        )}
        <div className="flex items-center justify-between pt-3">
          <span className="text-lg font-extrabold tracking-tight text-ink-900">{formatPrice(product.price)}</span>
          <button
            type="button"
            onClick={onAdd}
            disabled={outOfStock}
            aria-label={`Add ${product.name} to cart`}
            className={cn(
              'flex h-10 w-10 items-center justify-center rounded-full shadow-sm transition-all active:scale-95',
              added
                ? 'bg-brand-600 text-white'
                : outOfStock
                  ? 'bg-ink-100 text-ink-300'
                  : 'bg-brand-600 text-white hover:bg-brand-700 hover:shadow-md',
            )}
          >
            {added ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </Link>
  )
}
