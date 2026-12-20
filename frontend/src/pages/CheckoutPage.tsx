import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { MapPin, CreditCard, Lock, CheckCircle2 } from 'lucide-react'
import { useCart } from '@/context/CartContext'
import { useAuth } from '@/context/AuthContext'
import { formatPrice } from '@/utils/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SectionHeading } from '@/components/common/SectionHeading'

const schema = z.object({
  fullName: z.string().min(2, 'Enter your full name'),
  address: z.string().min(10, 'Enter a complete address'),
  city: z.string().min(2, 'Enter your city'),
  pincode: z.string().regex(/^[0-9]{6}$/, 'Enter a valid 6-digit pincode'),
  phone: z.string().regex(/^[0-9]{10}$/, 'Enter a valid 10-digit phone'),
})
type FormData = z.infer<typeof schema>

export function CheckoutPage() {
  const { lines, subtotal, clear } = useCart()
  const { isAuthenticated } = useAuth()
  const [placed, setPlaced] = useState(false)
  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({ resolver: zodResolver(schema) })

  const shipping = subtotal >= 999 ? 0 : 99
  const total = subtotal + shipping

  const onSubmit = () => {
    // Phase 1 placeholder — order + payment wiring comes in Phase 2/3.
    clear()
    setPlaced(true)
  }

  if (placed) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center px-4 py-24 text-center">
        <CheckCircle2 className="h-16 w-16 text-brand-500" />
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Order placed!</h1>
        <p className="mt-2 text-sm text-ink-500">
          This is a Phase 1 placeholder — real order creation and payment happen once the API layer is connected.
        </p>
        <div className="mt-8 flex gap-3">
          <Link to="/orders"><Button variant="outline">View orders</Button></Link>
          <Link to="/products"><Button>Continue shopping</Button></Link>
        </div>
      </div>
    )
  }

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-24 text-center">
        <h1 className="text-2xl font-bold text-ink-900">Nothing to check out</h1>
        <Link to="/products" className="mt-4 inline-block"><Button>Browse products</Button></Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <SectionHeading title="Checkout" subtitle="Delivery details and payment" />

      {!isAuthenticated && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          You'll need to <Link to="/login" className="font-semibold underline">sign in</Link> before placing a real order — auth connects in Phase 2.
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          {/* Shipping address */}
          <section className="rounded-xl border border-ink-200 bg-white p-6">
            <h2 className="flex items-center gap-2 font-bold text-ink-900"><MapPin className="h-5 w-5 text-brand-600" /> Shipping address</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-sm font-medium text-ink-700">Full name</label>
                <Input placeholder="Rohan Kumar" {...register('fullName')} />
                {errors.fullName && <p className="mt-1 text-xs text-red-600">{errors.fullName.message}</p>}
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-sm font-medium text-ink-700">Address</label>
                <Input placeholder="House no, street, area" {...register('address')} />
                {errors.address && <p className="mt-1 text-xs text-red-600">{errors.address.message}</p>}
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-700">City</label>
                <Input placeholder="Hyderabad" {...register('city')} />
                {errors.city && <p className="mt-1 text-xs text-red-600">{errors.city.message}</p>}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-ink-700">Pincode</label>
                  <Input placeholder="500001" maxLength={6} {...register('pincode')} />
                  {errors.pincode && <p className="mt-1 text-xs text-red-600">{errors.pincode.message}</p>}
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-ink-700">Phone</label>
                  <Input placeholder="9876543210" maxLength={10} {...register('phone')} />
                  {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone.message}</p>}
                </div>
              </div>
            </div>
          </section>

          {/* Payment */}
          <section className="rounded-xl border border-ink-200 bg-white p-6">
            <h2 className="flex items-center gap-2 font-bold text-ink-900"><CreditCard className="h-5 w-5 text-brand-600" /> Payment</h2>
            <div className="mt-4 space-y-3">
              <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-brand-500 bg-brand-50 p-4">
                <input type="radio" name="payment" defaultChecked className="accent-brand-600" />
                <div>
                  <p className="text-sm font-semibold text-ink-900">Razorpay (UPI, Cards, Netbanking)</p>
                  <p className="text-xs text-ink-500">Simulated mode until keys are configured</p>
                </div>
              </label>
              <label className="flex cursor-not-allowed items-center gap-3 rounded-lg border border-ink-200 p-4 opacity-60">
                <input type="radio" name="payment" disabled className="accent-brand-600" />
                <div>
                  <p className="text-sm font-semibold text-ink-900">Cash on Delivery</p>
                  <p className="text-xs text-ink-500">Coming soon</p>
                </div>
              </label>
            </div>
          </section>
        </div>

        {/* Summary */}
        <aside className="h-fit rounded-xl border border-ink-200 bg-white p-6">
          <h2 className="font-bold text-ink-900">Order summary</h2>
          <ul className="mt-4 space-y-3">
            {lines.map(({ product, quantity }) => (
              <li key={product.id} className="flex items-center gap-3 text-sm">
                <img src={product.imageUrl} alt={product.name} className="h-12 w-12 rounded-md object-cover" />
                <div className="flex-1">
                  <p className="font-medium text-ink-900 line-clamp-1">{product.name}</p>
                  <p className="text-xs text-ink-500">Qty {quantity}</p>
                </div>
                <span className="font-medium">{formatPrice(product.price * quantity)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-2 border-t border-ink-200 pt-4 text-sm">
            <div className="flex justify-between"><dt className="text-ink-500">Subtotal</dt><dd>{formatPrice(subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-500">Shipping</dt><dd>{shipping === 0 ? 'Free' : formatPrice(shipping)}</dd></div>
            <div className="flex justify-between text-base font-bold"><dt>Total</dt><dd>{formatPrice(total)}</dd></div>
          </dl>
          <Button type="submit" size="lg" className="mt-6 w-full">
            <Lock className="h-4 w-4" /> Place order
          </Button>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-ink-400">
            <Lock className="h-3 w-3" /> Secure checkout — payments processed by Razorpay
          </p>
        </aside>
      </form>
    </div>
  )
}
