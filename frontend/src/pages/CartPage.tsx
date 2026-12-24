import { Link } from 'react-router-dom'
import { Minus, Plus, Trash2, ShoppingBag, ArrowRight } from 'lucide-react'
import { useCart } from '@/context/CartContext'
import { formatPrice } from '@/utils/format'
import { Button } from '@/components/ui/button'
import { SectionHeading } from '@/components/common/SectionHeading'

const FREE_SHIPPING_THRESHOLD = 999

export function CartPage() {
  const { lines, subtotal, setQuantity, removeItem } = useCart()

  if (lines.length === 0) {
    return (
      <div className="mx-auto flex max-w-7xl flex-col items-center px-4 py-24 text-center">
        <ShoppingBag className="h-16 w-16 text-ink-300" />
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Your cart is empty</h1>
        <p className="mt-2 text-sm text-ink-500">Discover products our AI recommends for you.</p>
        <Link to="/products" className="mt-6">
          <Button size="lg">Continue shopping <ArrowRight className="h-4 w-4" /></Button>
        </Link>
      </div>
    )
  }

  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD || subtotal === 0 ? 0 : 99
  const toFreeShipping = FREE_SHIPPING_THRESHOLD - subtotal
  const progress = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100)

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <SectionHeading title="Shopping cart" subtitle={`${lines.length} line item${lines.length === 1 ? '' : 's'}`} />

      {/* Free shipping progress */}
      <div className="mb-8 rounded-xl border border-ink-200 bg-white p-4">
        <p className="text-sm text-ink-600">
          {toFreeShipping > 0 ? (
            <>Add <span className="font-semibold text-brand-700">{formatPrice(toFreeShipping)}</span> more for free shipping</>
          ) : (
            <span className="font-semibold text-brand-700">🎉 You've unlocked free shipping!</span>
          )}
        </p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink-100">
          <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          {lines.map(({ product, quantity }) => {
            const maxQty = Math.max(0, product.stockQuantity ?? 0)
            const overStock = maxQty > 0 && quantity > maxQty
            const outOfStock = maxQty <= 0
            return (
            <div key={product.id} className="flex gap-4 rounded-2xl border border-ink-200/80 bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
              <Link to={`/products/${product.id}`} className="shrink-0">
                <img src={product.imageUrl} alt={product.name} className="h-24 w-24 rounded-lg object-cover" />
              </Link>
              <div className="flex flex-1 flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Link to={`/products/${product.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                      {product.name}
                    </Link>
                    <p className="mt-0.5 text-sm text-ink-500">{formatPrice(product.price)} each</p>
                    {outOfStock && (
                      <p className="mt-1 text-xs font-medium text-red-600">Out of stock — remove to continue</p>
                    )}
                    {overStock && (
                      <p className="mt-1 text-xs font-medium text-amber-600">Only {maxQty} available</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(product.id)}
                    aria-label={`Remove ${product.name}`}
                    className="text-ink-400 transition-colors hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-auto flex items-center justify-between pt-3">
                  <div className="flex items-center rounded-lg border border-ink-300">
                    <button type="button" aria-label="Decrease" onClick={() => setQuantity(product.id, quantity - 1)} className="flex h-8 w-8 items-center justify-center text-ink-600 hover:bg-ink-50">
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-8 text-center text-sm font-semibold">{quantity}</span>
                    <button
                      type="button"
                      aria-label="Increase"
                      onClick={() => setQuantity(product.id, quantity + 1)}
                      disabled={outOfStock || quantity >= maxQty}
                      className="flex h-8 w-8 items-center justify-center text-ink-600 hover:bg-ink-50 disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <span className="font-bold text-ink-900">{formatPrice(product.price * quantity)}</span>
                </div>
              </div>
            </div>
            )
          })}
        </div>

        {/* Summary */}
        <aside className="h-fit rounded-2xl border border-ink-200/80 bg-white p-6 shadow-sm lg:sticky lg:top-24">
          <h2 className="text-lg font-bold text-ink-900">Order summary</h2>
          <dl className="mt-4 space-y-2.5 text-sm">
            <div className="flex justify-between"><dt className="text-ink-500">Subtotal</dt><dd className="font-medium">{formatPrice(subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-500">Shipping</dt><dd className="font-medium">{shipping === 0 ? 'Free' : formatPrice(shipping)}</dd></div>
            <div className="flex justify-between border-t border-ink-200 pt-3 text-base font-bold"><dt>Total</dt><dd>{formatPrice(subtotal + shipping)}</dd></div>
          </dl>
          <Link to="/checkout" className="mt-6 block">
            <Button className="w-full" size="lg">Proceed to checkout <ArrowRight className="h-4 w-4" /></Button>
          </Link>
          <Link to="/products" className="mt-3 block text-center text-sm font-medium text-brand-700 hover:underline">
            Continue shopping
          </Link>
        </aside>
      </div>
    </div>
  )
}
