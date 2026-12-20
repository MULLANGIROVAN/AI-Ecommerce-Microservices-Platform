import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { ProductCard } from '@/components/common/ProductCard'
import { SectionHeading } from '@/components/common/SectionHeading'
import { MOCK_CATEGORIES, MOCK_PRODUCTS } from '@/data/mock'
import { cn } from '@/lib/utils'

export function ProductsPage() {
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const debouncedQuery = useDebouncedValue(query, 250)
  const category = params.get('category') ?? 'All'
  const sort = params.get('sort') ?? 'featured'

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase()
    let list = MOCK_PRODUCTS.filter((p) => {
      const matchesCat = category === 'All' || p.category === category
      const matchesQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q)
      return matchesCat && matchesQ
    })
    if (sort === 'price-asc') list = [...list].sort((a, b) => a.price - b.price)
    if (sort === 'price-desc') list = [...list].sort((a, b) => b.price - a.price)
    if (sort === 'recommended') list = [...list].sort((a, b) => b.stockQuantity - a.stockQuantity)
    return list
  }, [debouncedQuery, category, sort])

  const setParam = (key: string, value: string, defaultValue: string) => {
    const next = new URLSearchParams(params)
    if (value === defaultValue) next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <SectionHeading
        title="All products"
        subtitle={`${filtered.length} item${filtered.length === 1 ? '' : 's'}${category !== 'All' ? ` in ${category}` : ''}`}
      />

      {/* Filters */}
      <div className="mb-8 flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          {MOCK_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setParam('category', cat, 'All')}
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
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name or description…"
            className="h-10 w-full max-w-sm rounded-lg border border-ink-300 bg-white px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
          <select
            value={sort}
            onChange={(e) => setParam('sort', e.target.value, 'featured')}
            className="h-10 rounded-lg border border-ink-300 bg-white px-3 text-sm text-ink-700 focus:border-brand-500 focus:outline-none"
          >
            <option value="featured">Sort: Featured</option>
            <option value="recommended">Sort: Recommended</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-ink-300 bg-white py-20 text-center">
          <p className="text-lg font-medium text-ink-700">No products match your filters</p>
          <p className="mt-1 text-sm text-ink-500">Try a different search or category.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {filtered.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
      )}
    </div>
  )
}
