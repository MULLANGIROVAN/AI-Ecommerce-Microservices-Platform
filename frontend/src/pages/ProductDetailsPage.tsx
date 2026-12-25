import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Heart, Minus, Plus, ShoppingCart, Truck, ShieldCheck, RotateCcw } from 'lucide-react'
import { getProductById, getProductsByCategory } from '@/services/products'
import { useRecommendations } from '@/hooks/useRecommendations'
import { useAuth } from '@/context/AuthContext'
import { ProductCard } from '@/components/common/ProductCard'
import { ProductReviews } from '@/components/common/ProductReviews'
import { StarRating } from '@/components/common/StarRating'
import { RecommendationSection } from '@/components/common/RecommendationSection'
import { SectionHeading } from '@/components/common/SectionHeading'
import { Loading as LoadingSpinner } from '@/components/common/Loading'
import { useCart } from '@/context/CartContext'
import { useWishlist } from '@/context/WishlistContext'
import { formatPrice } from '@/utils/format'
import { Button } from '@/components/ui/button'
import type { Product } from '@/types'

export function ProductDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const productId = id && /^\d+$/.test(id) ? Number(id) : null
  const { addItem } = useCart()
  const { has, toggle, full } = useWishlist()
  const { isAuthenticated } = useAuth()
  const [product, setProduct] = useState<Product | null>(null)
  const [related, setRelated] = useState<Product[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'not-found' | 'error'>('loading')
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState(false)

  const similar = useRecommendations('similar', { productId: productId ?? undefined, limit: 8 })
  const fbt = useRecommendations('fbt', { productId: productId ?? undefined, limit: 4 })

  useEffect(() => {
    if (productId == null) {
      setStatus('not-found')
      return
    }
    let cancelled = false
    setStatus('loading')
    getProductById(productId)
      .then(async (p) => {
        if (cancelled) return
        if (!p) {
          setStatus('not-found')
          return
        }
        setProduct(p)
        setStatus('ready')
        // Related products: same category via the real catalog endpoint.
        // (The AI recommendation service requires auth and is wired in a
        // later phase — this is real data, not mock.)
        try {
          const same = await getProductsByCategory(p.category)
          if (!cancelled) setRelated(same.filter((r) => r.id !== p.id).slice(0, 4))
        } catch {
          /* related section is optional — leave empty on failure */
        }
      })
      .catch(() => {
        if (!cancelled) setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [productId])

  if (status === 'loading') {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <LoadingSpinner label="Loading product…" />
      </div>
    )
  }

  if (status !== 'ready' || !product) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-24 text-center">
        <h1 className="text-2xl font-bold text-ink-900">
          {status === 'error' ? 'Could not load product' : 'Product not found'}
        </h1>
        <p className="mt-2 text-sm text-ink-500">
          {status === 'error' ? 'The catalog is unavailable right now.' : 'This product does not exist or was removed.'}
        </p>
        <Link to="/products" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-brand-700 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to catalog
        </Link>
      </div>
    )
  }

  const outOfStock = product.stockQuantity <= 0
  const wishlisted = has(product.id)
  const wishlistFull = full && !wishlisted

  const onWishlist = () => toggle(product)

  const onAdd = () => {
    addItem(product, quantity)
    setAdded(true)
    setTimeout(() => setAdded(false), 1500)
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Link to="/products" className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-ink-500 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" /> Back to catalog
      </Link>

      <div className="grid gap-10 lg:grid-cols-2">
        <div className="overflow-hidden rounded-3xl border border-ink-200/80 bg-white shadow-sm">
          {product.imageUrl ? (
            <img src={product.imageUrl} alt={product.name} className="aspect-square w-full object-cover" />
          ) : (
            <div className="flex aspect-square items-center justify-center text-ink-300">No image</div>
          )}
        </div>

        <div>
          <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">{product.category}</span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl">{product.name}</h1>
          {(product.ratingCount ?? 0) > 0 && product.ratingAvg != null && (
            <div className="mt-2 flex items-center gap-2">
              <StarRating rating={Number(product.ratingAvg)} />
              <span className="text-sm font-semibold text-ink-800">{Number(product.ratingAvg).toFixed(1)}</span>
              <span className="text-sm text-ink-500">· {product.ratingCount} review{product.ratingCount === 1 ? '' : 's'}</span>
            </div>
          )}
          <p className="mt-4 text-3xl font-extrabold tracking-tight text-brand-700">{formatPrice(product.price)}</p>
          <p className="mt-4 leading-relaxed text-ink-600">{product.description ?? 'No description available.'}</p>

          <div className="mt-6 flex items-center gap-3 text-sm">
            {outOfStock ? (
              <span className="font-medium text-red-600">Out of stock</span>
            ) : product.stockQuantity < 10 ? (
              <span className="font-medium text-amber-600">Only {product.stockQuantity} left</span>
            ) : (
              <span className="font-medium text-brand-700">In stock ({product.stockQuantity} available)</span>
            )}
          </div>

          <div className="mt-8 flex items-center gap-4">
            <div className="flex items-center rounded-xl border border-ink-300">
              <button type="button" aria-label="Decrease quantity" onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="flex h-11 w-10 items-center justify-center text-ink-600 hover:bg-ink-50">
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-10 text-center text-sm font-semibold">{quantity}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQuantity((q) => Math.min(Math.max(1, product.stockQuantity), q + 1))}
                disabled={outOfStock}
                className="flex h-11 w-10 items-center justify-center text-ink-600 hover:bg-ink-50 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <Button size="lg" onClick={onAdd} disabled={outOfStock} className="flex-1">
              <ShoppingCart className="h-4 w-4" />
              {added ? 'Added to cart ✓' : outOfStock ? 'Out of stock' : 'Add to cart'}
            </Button>
            <button
              type="button"
              onClick={onWishlist}
              aria-label={wishlisted ? 'Remove from wishlist' : wishlistFull ? 'Wishlist is full (25 items max)' : 'Add to wishlist'}
              aria-pressed={wishlisted}
              title={wishlistFull ? 'Wishlist is full (25 items max)' : undefined}
              className={
                wishlisted
                  ? 'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-red-500 text-white shadow-sm transition hover:bg-red-600'
                  : wishlistFull
                    ? 'flex h-12 w-12 shrink-0 cursor-not-allowed items-center justify-center rounded-xl border border-ink-200 text-ink-300'
                    : 'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-ink-300 text-ink-500 transition hover:border-red-300 hover:text-red-500'
              }
            >
              <Heart className={wishlisted ? 'h-5 w-5 fill-current' : 'h-5 w-5'} />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-3 gap-4 rounded-2xl border border-ink-200 bg-ink-50 p-4">
            {[
              { icon: Truck, text: 'Free shipping over ₹999' },
              { icon: ShieldCheck, text: 'Secure checkout' },
              { icon: RotateCcw, text: 'Easy returns' },
            ].map(({ icon: Icon, text }) => (
              <div key={text} className="flex flex-col items-center gap-1.5 text-center">
                <Icon className="h-5 w-5 text-brand-600" />
                <span className="text-xs font-medium text-ink-600">{text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* AI recommendations — authenticated customers only; guests keep the
          same-category fallback below (real catalog data, not mock). */}
      {isAuthenticated && productId != null && (
        <>
          <div className="mt-16">
            <RecommendationSection
              title="Similar products"
              subtitle="Picked by the recommendation engine"
              products={similar.products}
              loading={similar.loading}
              error={similar.error}
              empty={similar.empty}
              fallback={null}
            />
          </div>
          <div className="mt-12">
            <RecommendationSection
              title="Frequently bought together"
              subtitle="Often purchased with this item"
              products={fbt.products}
              loading={fbt.loading}
              error={fbt.error}
              empty={fbt.empty}
              fallback={null}
            />
          </div>
        </>
      )}

      <ProductReviews
        productId={product.id}
        onChanged={() => {
          // Refresh the product so the rating aggregate updates without
          // a full page reload.
          getProductById(product.id).then((p) => p && setProduct(p)).catch(() => {})
        }}
      />

      {related.length > 0 && (
        <section className="mt-16">
          <SectionHeading
            title={`More in ${product.category}`}
            subtitle="Related products from the catalog"
          />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {related.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}
    </div>
  )
}
