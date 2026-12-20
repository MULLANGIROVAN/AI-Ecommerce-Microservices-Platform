import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, Minus, Plus, ShoppingCart, Truck, ShieldCheck, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { MOCK_PRODUCTS, MOCK_RECOMMENDATIONS } from '@/data/mock'
import { ProductCard } from '@/components/common/ProductCard'
import { SectionHeading } from '@/components/common/SectionHeading'
import { useCart } from '@/context/CartContext'
import { formatPrice } from '@/utils/format'
import { Button } from '@/components/ui/button'

export function ProductDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const product = MOCK_PRODUCTS.find((p) => p.id === Number(id))
  const { addItem } = useCart()
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState(false)

  if (!product) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-24 text-center">
        <h1 className="text-2xl font-bold text-ink-900">Product not found</h1>
        <Link to="/products" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-brand-700 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to catalog
        </Link>
      </div>
    )
  }

  const outOfStock = product.stockQuantity <= 0
  const recommendations = MOCK_RECOMMENDATIONS.filter((p) => p.id !== product.id).slice(0, 4)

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
        <div className="overflow-hidden rounded-2xl border border-ink-200 bg-white">
          {product.imageUrl ? (
            <img src={product.imageUrl} alt={product.name} className="aspect-square w-full object-cover" />
          ) : (
            <div className="flex aspect-square items-center justify-center text-ink-300">No image</div>
          )}
        </div>

        <div>
          <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">{product.category}</span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-ink-900">{product.name}</h1>
          <p className="mt-4 text-2xl font-bold text-ink-900">{formatPrice(product.price)}</p>
          <p className="mt-4 leading-relaxed text-ink-600">{product.description ?? 'No description available.'}</p>

          <div className="mt-6 flex items-center gap-3 text-sm">
            {outOfStock ? (
              <span className="font-medium text-red-600">Out of stock</span>
            ) : product.stockQuantity < 10 ? (
              <span className="font-medium text-amber-600">Only {product.stockQuantity} left</span>
            ) : (
              <span className="font-medium text-brand-700">In stock</span>
            )}
          </div>

          <div className="mt-8 flex items-center gap-4">
            <div className="flex items-center rounded-lg border border-ink-300">
              <button type="button" aria-label="Decrease quantity" onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="flex h-11 w-10 items-center justify-center text-ink-600 hover:bg-ink-50">
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-10 text-center text-sm font-semibold">{quantity}</span>
              <button type="button" aria-label="Increase quantity" onClick={() => setQuantity((q) => Math.min(product.stockQuantity || 99, q + 1))} className="flex h-11 w-10 items-center justify-center text-ink-600 hover:bg-ink-50">
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <Button size="lg" onClick={onAdd} disabled={outOfStock} className="flex-1">
              <ShoppingCart className="h-4 w-4" />
              {added ? 'Added to cart ✓' : 'Add to cart'}
            </Button>
          </div>

          <div className="mt-10 grid grid-cols-3 gap-4 rounded-xl border border-ink-200 bg-ink-50 p-4">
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

      {recommendations.length > 0 && (
        <section className="mt-16">
          <SectionHeading title="You may also like" subtitle="AI-similar products" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {recommendations.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}
    </div>
  )
}
