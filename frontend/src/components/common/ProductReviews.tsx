import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Star, Trash2 } from 'lucide-react'
import { getProductReviews, upsertProductReview, deleteProductReview } from '@/services/products'
import { useAuth } from '@/context/AuthContext'
import { StarRating } from '@/components/common/StarRating'
import { Loading } from '@/components/common/Loading'
import { normalizeError } from '@/services/api'
import { formatDate } from '@/utils/format'
import { cn } from '@/lib/utils'
import type { ProductReview } from '@/types'

// Ratings & reviews section on the product detail page. Reads are
// public; writing needs any authenticated account (one review per
// product — resubmitting edits it). Owners and admins can delete.
export function ProductReviews({
  productId,
  onChanged,
}: {
  productId: number
  onChanged?: () => void
}) {
  const { isAuthenticated, user } = useAuth()
  const [reviews, setReviews] = useState<ProductReview[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [rating, setRating] = useState(0)
  const [hover, setHover] = useState(0)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [formInfo, setFormInfo] = useState<string | null>(null)

  const load = useCallback(() => {
    getProductReviews(productId)
      .then(setReviews)
      .catch(() => setError('Could not load reviews.'))
  }, [productId])

  useEffect(load, [load])

  const myReview = reviews?.find((r) => r.userEmail === user?.email) ?? null

  const submit = async () => {
    if (rating === 0) {
      setFormError('Please pick a star rating.')
      return
    }
    setBusy(true)
    setFormError(null)
    setFormInfo(null)
    try {
      await upsertProductReview(productId, { rating, comment: comment.trim() || undefined })
      setFormInfo(myReview ? 'Review updated.' : 'Thanks! Your review was posted.')
      setComment('')
      load()
      onChanged?.()
    } catch (e) {
      setFormError(normalizeError(e).message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async (review: ProductReview) => {
    if (!window.confirm('Delete this review?')) return
    try {
      await deleteProductReview(productId, review.id)
      load()
      onChanged?.()
    } catch (e) {
      setError(normalizeError(e).message)
    }
  }

  if (reviews === null && !error) {
    return <Loading label="Loading reviews…" />
  }

  return (
    <section className="mt-16 rounded-2xl border border-ink-200 bg-white p-6">
      <h2 className="text-lg font-bold text-ink-900">Ratings &amp; reviews</h2>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      {/* Write / edit form — authenticated users only */}
      {isAuthenticated ? (
        <div className="mt-4 rounded-xl border border-ink-200 bg-ink-50/60 p-4">
          <p className="text-sm font-semibold text-ink-800">
            {myReview ? 'Edit your review' : 'Write a review'}
          </p>
          <div
            className="mt-2 flex items-center gap-1"
            onMouseLeave={() => setHover(0)}
          >
            {[1, 2, 3, 4, 5].map((i) => (
              <button
                key={i}
                type="button"
                aria-label={`${i} star${i > 1 ? 's' : ''}`}
                onMouseEnter={() => setHover(i)}
                onClick={() => setRating(i)}
                className="p-0.5 transition-transform hover:scale-110"
              >
                <Star
                  className={cn(
                    'h-6 w-6',
                    i <= (hover || rating)
                      ? 'fill-amber-400 text-amber-400'
                      : 'fill-ink-100 text-ink-200',
                  )}
                />
              </button>
            ))}
            {rating > 0 && <span className="ml-2 text-sm font-medium text-ink-600">{rating}/5</span>}
          </div>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="Share your experience with this product…"
            className="mt-3 w-full rounded-lg border border-ink-300 px-3 py-2 text-sm text-ink-800 placeholder:text-ink-400 focus:border-brand-500 focus:outline-none"
          />
          {formError && <p className="mt-2 text-sm text-red-600">{formError}</p>}
          {formInfo && <p className="mt-2 text-sm text-emerald-700">{formInfo}</p>}
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="mt-3 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50"
          >
            {busy ? 'Posting…' : myReview ? 'Update review' : 'Post review'}
          </button>
        </div>
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-ink-300 px-4 py-3 text-sm text-ink-500">
          <Link to="/login" className="font-medium text-brand-700 hover:underline">Sign in</Link>{' '}
          to rate and review this product.
        </p>
      )}

      {/* Review list */}
      <ul className="mt-6 divide-y divide-ink-100">
        {(reviews ?? []).length === 0 && (
          <li className="py-6 text-center text-sm text-ink-400">No reviews yet — be the first!</li>
        )}
        {(reviews ?? []).map((r) => {
          const own = r.userEmail === user?.email
          const canDelete = own || user?.role === 'ADMIN'
          return (
            <li key={r.id} className="py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <StarRating rating={r.rating} starClassName="h-3.5 w-3.5" />
                    <span className="truncate text-xs text-ink-500">
                      {r.userEmail.split('@')[0]} · {formatDate(r.createdAt)}
                    </span>
                  </div>
                  {r.comment && <p className="mt-1.5 text-sm text-ink-700">{r.comment}</p>}
                </div>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => remove(r)}
                    aria-label="Delete review"
                    title={own ? 'Delete your review' : 'Delete review (admin)'}
                    className="shrink-0 rounded-lg p-1.5 text-ink-400 transition hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
