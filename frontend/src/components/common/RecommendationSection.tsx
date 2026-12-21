import type { ReactNode } from 'react'
import { ProductCard } from './ProductCard'
import { SectionHeading } from './SectionHeading'
import type { Product } from '@/types'

interface RecommendationSectionProps {
  title: string
  subtitle?: string
  products: Product[]
  loading: boolean
  error: boolean
  empty: boolean
  // Rendered instead of the grid when there is nothing to show
  // (empty result or service failure) — return null to hide the section.
  fallback?: ReactNode | null
  action?: ReactNode
}

export function RecommendationSection({
  title,
  subtitle,
  products,
  loading,
  error,
  empty,
  fallback = null,
  action,
}: RecommendationSectionProps) {
  const nothingToShow = !loading && (error || empty || products.length === 0)

  // No fallback provided and nothing to show -> hide the whole section
  // rather than leaving a bare heading.
  if (nothingToShow && fallback == null) return null

  return (
    <section>
      <SectionHeading title={title} subtitle={subtitle} action={action} />
      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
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
      ) : nothingToShow ? (
        fallback
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {products.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
      )}
    </section>
  )
}
