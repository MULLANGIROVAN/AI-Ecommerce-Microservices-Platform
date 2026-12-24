import { Link } from 'react-router-dom'
import { Plus, Check } from 'lucide-react'
import { useState } from 'react'
import type { Product } from '@/types'
import { useCart } from '@/context/CartContext'
import { formatPrice } from '@/utils/format'
import { cn } from '@/lib/utils'

interface ProductCardProps {
  product: Product
  className?: string
}

export function ProductCard({ product, className }: ProductCardProps) {
  const { addItem } = useCart()
  const [added, setAdded] = useState(false)
  const outOfStock = product.stockQuantity <= 0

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
        'group flex flex-col overflow-hidden rounded-xl border border-ink-200 bg-white transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg hover:shadow-brand-900/5',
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
      </div>

      <div className="flex flex-1 flex-col gap-1 p-4">
        <h3 className="line-clamp-2 text-sm font-semibold text-ink-900 group-hover:text-brand-700">
          {product.name}
        </h3>
        {product.description && (
          <p className="line-clamp-2 text-xs text-ink-500">{product.description}</p>
        )}
        <div className="mt-auto flex items-center justify-between pt-3">
          <span className="text-base font-bold text-ink-900">{formatPrice(product.price)}</span>
          <button
            type="button"
            onClick={onAdd}
            disabled={outOfStock}
            aria-label={`Add ${product.name} to cart`}
            className={cn(
              'flex h-9 w-9 items-center justify-center rounded-full transition-colors',
              added
                ? 'bg-brand-600 text-white'
                : outOfStock
                  ? 'bg-ink-100 text-ink-300'
                  : 'bg-brand-50 text-brand-700 hover:bg-brand-600 hover:text-white',
            )}
          >
            {added ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </Link>
  )
}
