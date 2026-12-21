import { useEffect, useRef, useState } from 'react'
import {
  getPersonalized,
  getTrending,
  getSimilar,
  getFrequentlyBoughtTogether,
  hydrateRecommendations,
  type RecommendationKind,
} from '@/services/recommendations'
import { useAuth } from '@/context/AuthContext'
import type { Product } from '@/types'

export interface RecommendationsState {
  products: Product[]
  loading: boolean
  error: boolean
  // 'empty' = service responded but had nothing to recommend (e.g. a
  // first-time user with no history) — distinct from a failure.
  empty: boolean
}

const FETCHERS: Record<RecommendationKind, (productId: number | undefined, limit: number) => Promise<import('@/types').RecommendationList>> = {
  personalized: (_id, limit) => getPersonalized(limit),
  trending: (_id, limit) => getTrending(limit),
  similar: (id, limit) => getSimilar(id ?? 0, limit),
  fbt: (id, limit) => getFrequentlyBoughtTogether(id ?? 0, limit),
}

interface CacheEntry {
  products: Product[]
  empty: boolean
  at: number
}

// Session cache keyed by user+kind+product — user-specific results can never
// leak across accounts because the key contains the caller's email, and a
// logout simply stops rendering these sections.
const cache = new Map<string, CacheEntry>()
const CACHE_TTL_MS = 5 * 60 * 1000
const inflight = new Map<string, Promise<CacheEntry>>()

async function load(kind: RecommendationKind, productId: number | undefined, excludeId: number | undefined, email: string, limit: number): Promise<CacheEntry> {
  const key = `${email}:${kind}:${productId ?? ''}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit

  const pending = inflight.get(key)
  if (pending) return pending

  const promise = (async (): Promise<CacheEntry> => {
    const list = await FETCHERS[kind](productId, limit)
    const products = await hydrateRecommendations(list.items, excludeId)
    const entry: CacheEntry = { products, empty: list.items.length === 0, at: Date.now() }
    cache.set(key, entry)
    return entry
  })()

  inflight.set(key, promise)
  try {
    return await promise
  } finally {
    inflight.delete(key)
  }
}

export function useRecommendations(
  kind: RecommendationKind,
  opts: { productId?: number; limit?: number; enabled?: boolean } = {},
): RecommendationsState {
  const { productId, limit = 8, enabled = true } = opts
  const { isAuthenticated, user } = useAuth()
  const [state, setState] = useState<RecommendationsState>({
    products: [],
    loading: false,
    error: false,
    empty: false,
  })
  const seq = useRef(0)

  // Recommendations require a customer JWT — never fire unauthenticated.
  const active = enabled && isAuthenticated

  useEffect(() => {
    if (!active || !user) {
      setState({ products: [], loading: false, error: false, empty: false })
      return
    }
    const id = ++seq.current
    setState((s) => ({ ...s, loading: true, error: false }))
    load(kind, productId, productId, user.email, limit)
      .then((entry) => {
        if (seq.current !== id) return
        setState({ products: entry.products, loading: false, error: false, empty: entry.empty })
      })
      .catch(() => {
        if (seq.current === id) {
          setState({ products: [], loading: false, error: true, empty: false })
        }
      })
  }, [active, user, kind, productId, limit])

  return state
}
