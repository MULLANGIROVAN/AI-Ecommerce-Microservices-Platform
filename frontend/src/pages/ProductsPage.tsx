import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, SearchX, Sparkles, ArrowRight } from 'lucide-react'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useProductCatalogue } from '@/hooks/useProductCatalogue'
import { useRecommendations } from '@/hooks/useRecommendations'
import { useAuth } from '@/context/AuthContext'
import { ProductCard } from '@/components/common/ProductCard'
import { RecommendationSection } from '@/components/common/RecommendationSection'
import { SectionHeading } from '@/components/common/SectionHeading'
import { ErrorState } from '@/components/common/ErrorState'
import { Loading } from '@/components/common/Loading'
import { getCategories } from '@/services/products'
import { cn } from '@/lib/utils'

const SORT_OPTIONS = [
  { value: 'featured', label: 'Sort: Featured', sortBy: undefined, sortDirection: undefined },
  { value: 'price-asc', label: 'Price: Low to High', sortBy: 'price', sortDirection: 'asc' },
  { value: 'price-desc', label: 'Price: High to Low', sortBy: 'price', sortDirection: 'desc' },
  { value: 'name', label: 'Name: A to Z', sortBy: 'name', sortDirection: 'asc' },
  { value: 'newest', label: 'Newest', sortBy: 'newest', sortDirection: 'desc' },
  // Not a catalogue sort — switches the page into recommendation mode
  // (navbar "Recommended" link lands here via ?sort=recommended).
  { value: 'recommended', label: 'Recommended for you', sortBy: undefined, sortDirection: undefined },
] as const

const PAGE_SIZE = 12

export function ProductsPage() {
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const debouncedQuery = useDebouncedValue(query, 300)
  const [categories, setCategories] = useState<string[]>([])

  const category = params.get('category') ?? ''
  const sort = params.get('sort') ?? 'featured'
  const isRecommended = sort === 'recommended'
  const minPrice = params.get('minPrice')
  const maxPrice = params.get('maxPrice')
  const inStock = params.get('inStock') === 'true'
  const page = Math.max(0, Number(params.get('page') ?? '0') || 0)

  const sortOpt = SORT_OPTIONS.find((o) => o.value === sort) ?? SORT_OPTIONS[0]

  const apiQuery = useMemo(
    () => ({
      q: debouncedQuery.trim() || undefined,
      category: category || undefined,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      inStock: inStock || undefined,
      sortBy: sortOpt.sortBy,
      sortDirection: sortOpt.sortDirection,
      page,
      size: PAGE_SIZE,
    }),
    [debouncedQuery, category, minPrice, maxPrice, inStock, sortOpt, page],
  )

  const { isAuthenticated } = useAuth()
  const { products, totalElements, totalPages, loading, error, usingFallback, reload } =
    useProductCatalogue(apiQuery, !isRecommended)
  const recommended = useRecommendations('personalized', { limit: 24 })

  useEffect(() => {
    getCategories().then(setCategories).catch(() => setCategories([]))
  }, [])

  const setParam = (key: string, value: string, defaultValue = '') => {
    const next = new URLSearchParams(params)
    if (value === defaultValue) next.delete(key)
    else next.set(key, value)
    if (key !== 'page') next.delete('page') // any filter change resets pagination
    setParams(next, { replace: true })
  }

  const goToPage = (p: number) => {
    const next = new URLSearchParams(params)
    if (p <= 0) next.delete('page')
    else next.set('page', String(p))
    setParams(next, { replace: true })
  }

  // Recommendation mode (?sort=recommended): the catalogue filters and
  // pagination don't apply — show engine picks instead. Guests get a
  // sign-in prompt since the recommendations API requires a JWT.
  if (isRecommended) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        {!isAuthenticated ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-ink-300 bg-white px-6 py-16 text-center">
            <Sparkles className="h-10 w-10 text-brand-500" />
            <h2 className="text-xl font-bold text-ink-900">Recommended for you</h2>
            <p className="max-w-md text-sm text-ink-500">
              Sign in and our recommendation engine tailors suggestions to your orders.
            </p>
            <Link
              to="/login"
              className="mt-2 inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Sign in <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <RecommendationSection
            title="Recommended for you"
            subtitle="Picked for your account based on your order history"
            products={recommended.products}
            loading={recommended.loading}
            error={recommended.error}
            empty={recommended.empty}
            fallback={
              <div className="rounded-2xl border border-dashed border-ink-300 bg-ink-50 px-6 py-10 text-center">
                <p className="text-sm text-ink-500">
                  {recommended.error
                    ? 'Recommendations are unavailable right now — browse the catalog instead.'
                    : 'No personalized picks yet — place an order and we will learn your taste.'}
                </p>
                <Link to="/products" className="mt-3 inline-block text-sm font-medium text-brand-700 hover:underline">
                  Browse all products →
                </Link>
              </div>
            }
          />
        )}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <SectionHeading
        title="All products"
        subtitle={`${totalElements} item${totalElements === 1 ? '' : 's'}${category ? ` in ${category}` : ''}`}
      />

      {usingFallback && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          Search service is offline — showing catalogue results with basic filtering.
        </div>
      )}

      {/* Filters */}
      <div className="mb-8 flex flex-col gap-4">
        {categories.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setParam('category', '', '')}
              className={cn(
                'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
                !category
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-ink-300 bg-white text-ink-600 hover:border-brand-400 hover:text-brand-700',
              )}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setParam('category', cat, '')}
                className={cn(
                  'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
                  category === cat
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-ink-300 bg-white text-ink-600 hover:border-brand-400 hover:text-brand-700',
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products…"
            className="h-10 w-full max-w-sm rounded-xl border border-ink-300 bg-white px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-sm text-ink-600">
              ₹
              <input
                type="number"
                min={0}
                value={minPrice ?? ''}
                onChange={(e) => setParam('minPrice', e.target.value)}
                placeholder="Min"
                className="h-10 w-20 rounded-xl border border-ink-300 bg-white px-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </label>
            <span className="text-sm text-ink-400">–</span>
            <label className="flex items-center gap-1.5 text-sm text-ink-600">
              ₹
              <input
                type="number"
                min={0}
                value={maxPrice ?? ''}
                onChange={(e) => setParam('maxPrice', e.target.value)}
                placeholder="Max"
                className="h-10 w-20 rounded-xl border border-ink-300 bg-white px-2 text-sm focus:border-brand-500 focus:outline-none"
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-ink-600">
              <input
                type="checkbox"
                checked={inStock}
                onChange={(e) => setParam('inStock', e.target.checked ? 'true' : '', '')}
                className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500"
              />
              In stock only
            </label>
            <select
              value={sort}
              onChange={(e) => setParam('sort', e.target.value, 'featured')}
              className="h-10 rounded-xl border border-ink-300 bg-white px-3 text-sm text-ink-700 focus:border-brand-500 focus:outline-none"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: PAGE_SIZE }).map((_, i) => (
            <div key={i} className="animate-pulse overflow-hidden rounded-2xl border border-ink-200 bg-white">
              <div className="aspect-square bg-ink-100" />
              <div className="space-y-2 p-3">
                <div className="h-3 w-3/4 rounded bg-ink-100" />
                <div className="h-4 w-1/2 rounded bg-ink-100" />
              </div>
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-300 bg-white py-20 text-center">
          <SearchX className="mx-auto h-12 w-12 text-ink-300" />
          <p className="mt-3 text-lg font-medium text-ink-700">No products match your filters</p>
          <p className="mt-1 text-sm text-ink-500">Try a different search or category.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {products.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
          {totalPages > 1 && (
            <div className="mt-10 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => goToPage(page - 1)}
                disabled={page <= 0}
                className="flex h-10 items-center gap-1 rounded-xl border border-ink-300 bg-white px-4 text-sm font-medium text-ink-700 transition-colors hover:border-brand-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>
              <span className="text-sm text-ink-600">
                Page {page + 1} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() => goToPage(page + 1)}
                disabled={page >= totalPages - 1}
                className="flex h-10 items-center gap-1 rounded-xl border border-ink-300 bg-white px-4 text-sm font-medium text-ink-700 transition-colors hover:border-brand-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </>
      )}
      {loading && products.length > 0 && <Loading className="mt-4" />}
    </div>
  )
}
