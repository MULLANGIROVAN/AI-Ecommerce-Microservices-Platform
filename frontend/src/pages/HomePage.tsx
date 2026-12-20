import { Link } from 'react-router-dom'
import { ArrowRight, Sparkles, Truck, ShieldCheck, Headphones } from 'lucide-react'
import { ProductCard } from '@/components/common/ProductCard'
import { SectionHeading } from '@/components/common/SectionHeading'
import { MOCK_CATEGORIES, MOCK_PRODUCTS, MOCK_RECOMMENDATIONS } from '@/data/mock'
import { formatPrice } from '@/utils/format'

export function HomePage() {
  const featured = MOCK_PRODUCTS.slice(0, 4)

  return (
    <div className="animate-fade-in">
      {/* Hero */}
      <section className="relative overflow-hidden bg-ink-950">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-96 w-96 rounded-full bg-brand-400/10 blur-3xl" />
        <div className="relative mx-auto flex max-w-7xl flex-col items-start gap-8 px-4 py-20 sm:px-6 lg:flex-row lg:items-center lg:py-28">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-500/30 bg-brand-500/10 px-3 py-1 text-xs font-medium text-brand-300">
              <Sparkles className="h-3.5 w-3.5" />
              AI-powered recommendations
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl lg:text-6xl">
              Shopping, intelligently curated for you
            </h1>
            <p className="mt-5 max-w-lg text-lg text-ink-300">
              Discover products picked by our recommendation engine — similar items, trending picks, and what pairs well together.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/products"
                className="inline-flex h-12 items-center gap-2 rounded-lg bg-brand-500 px-6 text-base font-semibold text-white transition-colors hover:bg-brand-400"
              >
                Shop now <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/products?sort=recommended"
                className="inline-flex h-12 items-center rounded-lg border border-white/20 px-6 text-base font-semibold text-white transition-colors hover:bg-white/10"
              >
                For you
              </Link>
            </div>
          </div>
          <div className="grid w-full max-w-md grid-cols-2 gap-4">
            {MOCK_PRODUCTS.slice(0, 4).map((p) => (
              <Link
                key={p.id}
                to={`/products/${p.id}`}
                className="group overflow-hidden rounded-xl border border-white/10 bg-white/5 backdrop-blur transition-colors hover:border-brand-500/40"
              >
                <img src={p.imageUrl} alt={p.name} className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                <div className="p-3">
                  <p className="truncate text-sm font-medium text-white">{p.name}</p>
                  <p className="mt-0.5 text-sm font-bold text-brand-400">{formatPrice(p.price)}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Trust strip */}
      <section className="border-b border-ink-200 bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-8 sm:grid-cols-3 sm:px-6">
          {[
            { icon: Truck, title: 'Free shipping', text: 'On all orders over ₹999' },
            { icon: ShieldCheck, title: 'Secure payments', text: 'Razorpay-powered checkout' },
            { icon: Headphones, title: '24/7 support', text: 'We are here to help' },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink-900">{title}</p>
                <p className="text-xs text-ink-500">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <SectionHeading title="Shop by category" subtitle="Browse curated collections" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {MOCK_CATEGORIES.filter((c) => c !== 'All').map((cat) => {
            const img = MOCK_PRODUCTS.find((p) => p.category === cat)?.imageUrl
            return (
              <Link
                key={cat}
                to={`/products?category=${encodeURIComponent(cat)}`}
                className="group relative overflow-hidden rounded-xl"
              >
                <img src={img} alt={cat} className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-ink-950/70 to-transparent" />
                <span className="absolute bottom-3 left-3 text-lg font-bold text-white">{cat}</span>
              </Link>
            )
          })}
        </div>
      </section>

      {/* Featured products */}
      <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6">
        <SectionHeading
          title="Featured products"
          subtitle="Hand-picked by our merchandising team"
          action={<Link to="/products" className="text-sm font-medium text-brand-700 hover:underline">View all →</Link>}
        />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {featured.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
      </section>

      {/* AI recommendations */}
      <section className="border-y border-ink-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <SectionHeading
            title="Recommended for you"
            subtitle="Powered by our AI recommendation engine — content-based + popularity scoring"
            action={<Link to="/products?sort=recommended" className="text-sm font-medium text-brand-700 hover:underline">See all →</Link>}
          />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {MOCK_RECOMMENDATIONS.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </div>
      </section>
    </div>
  )
}
