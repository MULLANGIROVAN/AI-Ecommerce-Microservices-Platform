import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Sparkles, Truck, ShieldCheck, Headphones, Banknote, RotateCcw } from 'lucide-react'
import { ProductCard } from '@/components/common/ProductCard'
import { RecommendationSection } from '@/components/common/RecommendationSection'
import { SectionHeading } from '@/components/common/SectionHeading'
import { getCategories, getProducts, getProductsByCategory } from '@/services/products'
import { useRecommendations } from '@/hooks/useRecommendations'
import { useAuth } from '@/context/AuthContext'
import { formatPrice } from '@/utils/format'
import type { Product } from '@/types'

const GRID = 'grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4'

// Category tiles need a representative image — one catalog fetch per
// category, cached for the session.
const categoryImages = new Map<string, string | undefined>()
async function categoryImage(category: string): Promise<string | undefined> {
  if (categoryImages.has(category)) return categoryImages.get(category)
  try {
    const products = await getProductsByCategory(category)
    const url = products[0]?.imageUrl
    categoryImages.set(category, url)
    return url
  } catch {
    categoryImages.set(category, undefined)
    return undefined
  }
}

export function HomePage() {
  const { isAuthenticated } = useAuth()
  const [featured, setFeatured] = useState<Product[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [images, setImages] = useState<Record<string, string | undefined>>({})
  const [catalogLoading, setCatalogLoading] = useState(true)

  const personalized = useRecommendations('personalized', { limit: 8 })
  const trending = useRecommendations('trending', { limit: 8 })

  useEffect(() => {
    let cancelled = false
    // "Featured" = newest catalog entries — the honest equivalent of a
    // merchandising pick until a real featured flag exists.
    getProducts({ page: 0, size: 8, sort: 'id,desc' })
      .then((res) => {
        if (!cancelled) setFeatured(res.content.slice(0, 4))
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setCatalogLoading(false)
      })
    getCategories()
      .then(async (cats) => {
        if (cancelled) return
        setCategories(cats.slice(0, 8))
        const entries = await Promise.all(cats.slice(0, 8).map(async (c) => [c, await categoryImage(c)] as const))
        if (!cancelled) setImages(Object.fromEntries(entries))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const heroProducts = featured.length > 0 ? featured : []

  return (
    <div className="animate-fade-in">
      {/* Hero */}
      <section className="relative overflow-hidden bg-brand-50">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-96 w-96 rounded-full bg-brand-300/20 blur-3xl" />
        <div className="relative mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-7xl flex-col items-start justify-center gap-8 px-4 py-12 sm:px-6 lg:flex-row lg:items-center lg:justify-start lg:py-16">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-500/30 bg-brand-500/10 px-3 py-1 text-xs font-medium text-brand-700">
              <Sparkles className="h-3.5 w-3.5" />
              Smart product discovery
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight text-ink-900 sm:text-5xl lg:text-6xl">
              Shopping,{" "}
              <span className="bg-gradient-to-r from-brand-600 to-brand-500 bg-clip-text text-transparent">
                intelligently
              </span>{" "}
              curated for you
            </h1>
            <p className="mt-5 max-w-lg text-lg text-ink-600">
              Discover products picked by our recommendation engine — similar items,
              trending picks, and what pairs well together.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/products"
                className="group inline-flex h-12 items-center gap-2 rounded-lg bg-brand-500 px-6 text-base font-semibold text-white shadow-lg shadow-brand-500/25 transition-all hover:bg-brand-400 hover:shadow-brand-400/30"
              >
                Shop now <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              {isAuthenticated && (
                <Link
                  to="/products?sort=newest"
                  className="inline-flex h-12 items-center rounded-lg border border-ink-300 bg-white px-6 text-base font-semibold text-ink-700 transition-colors hover:bg-ink-50"
                >
                  New arrivals
                </Link>
              )}
            </div>
            {/* Trust cues */}
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs text-ink-500">
              <span className="flex items-center gap-1.5"><Truck className="h-3.5 w-3.5 text-brand-600" /> Free shipping ₹999+</span>
              <span className="flex items-center gap-1.5"><Banknote className="h-3.5 w-3.5 text-brand-600" /> COD available</span>
              <span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-brand-600" /> Secure checkout</span>
              <span className="flex items-center gap-1.5"><RotateCcw className="h-3.5 w-3.5 text-brand-600" /> Easy returns</span>
            </div>
          </div>
          <div className="grid w-full max-w-md grid-cols-2 gap-4">
            {heroProducts.length > 0 ? (
              heroProducts.map((p) => (
                <Link
                  key={p.id}
                  to={`/products/${p.id}`}
                  className="group overflow-hidden rounded-xl border border-ink-200 bg-white shadow-sm transition-all hover:shadow-md"
                >
                  {p.imageUrl ? (
                    <img src={p.imageUrl} alt={p.name} className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                  ) : (
                    <div className="flex aspect-square items-center justify-center text-ink-300 text-xs">No image</div>
                  )}
                  <div className="p-3">
                    <p className="truncate text-sm font-medium text-ink-900">{p.name}</p>
                    <p className="mt-0.5 text-sm font-bold text-brand-600">{formatPrice(p.price)}</p>
                  </div>
                </Link>
              ))
            ) : (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="aspect-[4/5] animate-pulse rounded-xl border border-ink-200 bg-ink-100" />
              ))
            )}
          </div>
        </div>
      </section>

      {/* Trust strip */}
      <section className="border-b border-ink-200">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-8 sm:px-6 lg:grid-cols-4">
          {[
            { icon: Truck, title: 'Free shipping', text: 'On all orders over ₹999' },
            { icon: ShieldCheck, title: 'Secure payments', text: 'UPI, cards & COD' },
            { icon: Banknote, title: 'Cash on Delivery', text: 'Pay when it arrives' },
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
        <SectionHeading title="Shop by category" subtitle="Browse the catalog" />
        {categories.length === 0 ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="aspect-[4/3] animate-pulse rounded-xl bg-ink-100" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {categories.map((cat) => (
              <Link
                key={cat}
                to={`/products?category=${encodeURIComponent(cat)}`}
                className="group relative overflow-hidden rounded-xl"
              >
                {images[cat] ? (
                  <img src={images[cat]} alt={cat} className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                ) : (
                  <div className="flex aspect-[4/3] w-full items-center justify-center bg-ink-100 text-sm text-ink-400">{cat}</div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-ink-950/70 to-transparent transition-opacity group-hover:from-ink-950/80" />
                <span className="absolute bottom-3 left-3 flex items-center gap-1.5 text-lg font-bold text-white">
                  {cat}
                  <ArrowUpRight className="h-4 w-4 opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100" />
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Featured products */}
      <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6">
        <SectionHeading
          title="Featured products"
          subtitle="Latest additions to the catalog"
          action={<Link to="/products?sort=newest" className="text-sm font-medium text-brand-700 hover:underline">View all →</Link>}
        />
        {catalogLoading ? (
          <div className={GRID}>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="animate-pulse overflow-hidden rounded-xl border border-ink-200 bg-white">
                <div className="aspect-square bg-ink-100" />
                <div className="space-y-2 p-3">
                  <div className="h-3 w-3/4 rounded bg-ink-100" />
                  <div className="h-4 w-1/2 rounded bg-ink-100" />
                </div>
              </div>
            ))}
          </div>
        ) : featured.length === 0 ? (
          <div className="rounded-xl border border-dashed border-ink-300 bg-white py-16 text-center">
            <p className="text-ink-500">The catalog is empty right now.</p>
          </div>
        ) : (
          <div className={GRID}>
            {featured.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        )}
      </section>

      {/* Personalized recommendations — authenticated customers only */}
      {isAuthenticated ? (
        <section className="border-y border-ink-200">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
            <RecommendationSection
              title="Recommended for you"
              subtitle="Picked for your account based on your order history"
              products={personalized.products}
              loading={personalized.loading}
              error={personalized.error}
              empty={personalized.empty}
              fallback={
                <div className="rounded-xl border border-dashed border-ink-300 bg-ink-50 px-6 py-10 text-center">
                  <p className="text-sm text-ink-500">
                    {personalized.error
                      ? 'Recommendations are unavailable right now — browse the catalog instead.'
                      : 'No personalized picks yet — place an order and we will learn your taste.'}
                  </p>
                  <Link to="/products" className="mt-3 inline-block text-sm font-medium text-brand-700 hover:underline">
                    Browse all products →
                  </Link>
                </div>
              }
            />
          </div>
        </section>
      ) : (
        <section className="border-y border-ink-200">
          <div className="mx-auto flex max-w-7xl flex-col items-center gap-3 px-4 py-14 text-center sm:px-6">
            <Sparkles className="h-8 w-8 text-brand-500" />
            <h2 className="text-xl font-bold text-ink-900">Get personalized picks</h2>
            <p className="max-w-md text-sm text-ink-500">
              Sign in and our recommendation engine tailors suggestions to your orders.
            </p>
            <Link to="/login" className="mt-2 inline-flex h-10 items-center gap-2 rounded-lg bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700">
              Sign in <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      )}

      {/* Trending — authenticated customers only */}
      {isAuthenticated && (
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <RecommendationSection
            title="Trending products"
            subtitle="Popular across recent orders"
            products={trending.products}
            loading={trending.loading}
            error={trending.error}
            empty={trending.empty}
            fallback={null}
          />
        </section>
      )}
    </div>
  )
}
