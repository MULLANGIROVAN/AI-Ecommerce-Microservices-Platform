import { Star } from 'lucide-react'
import { cn } from '@/lib/utils'

// Read-only star display — filled stars rounded to nearest half isn't
// needed; we show full stars for the rounded rating plus the numeric
// average alongside.
export function StarRating({
  rating,
  className,
  starClassName = 'h-4 w-4',
}: {
  rating: number
  className?: string
  starClassName?: string
}) {
  const rounded = Math.round(rating)
  return (
    <span className={cn('inline-flex items-center gap-0.5', className)} aria-label={`${rating.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          className={cn(
            starClassName,
            i <= rounded ? 'fill-amber-400 text-amber-400' : 'fill-ink-100 text-ink-200',
          )}
        />
      ))}
    </span>
  )
}
