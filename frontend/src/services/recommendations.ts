import api from './api'
import { getProductById } from './products'
import type { Product, RecommendationItem, RecommendationList } from '@/types'

// AI Recommendation Service contract (verified against recommendations.py
// router + schemas.py). ALL endpoints require a valid customer JWT —
// guests get 401 and callers must not invoke them.
//   GET /api/recommendations/personalized?limit=        -> RecommendationList
//   GET /api/recommendations/similar/{productId}?limit= -> RecommendationList
//   GET /api/recommendations/trending?limit=            -> RecommendationList
//   GET /api/recommendations/frequently-bought-together/{productId}?limit=
//       -> RecommendationList
//   GET /api/recommendations/health                     -> {status:'UP'} (public)
// Recommendation items carry only {product_id,name,category,price,score,
// reason} — hydrate to full Product (image/stock) via product-service.

export type RecommendationKind = 'personalized' | 'trending' | 'similar' | 'fbt'

async function fetchList(path: string, limit?: number): Promise<RecommendationList> {
  const res = await api.get<RecommendationList>(path, {
    params: limit ? { limit } : {},
  })
  return res.data
}

export function getPersonalized(limit = 8): Promise<RecommendationList> {
  return fetchList('/api/recommendations/personalized', limit)
}

export function getTrending(limit = 8): Promise<RecommendationList> {
  return fetchList('/api/recommendations/trending', limit)
}

export function getSimilar(productId: number, limit = 8): Promise<RecommendationList> {
  return fetchList(`/api/recommendations/similar/${productId}`, limit)
}

export function getFrequentlyBoughtTogether(productId: number, limit = 4): Promise<RecommendationList> {
  return fetchList(`/api/recommendations/frequently-bought-together/${productId}`, limit)
}

// Convert recommendation items into renderable Products by fetching each
// product's authoritative record (image, stock, current price). Items whose
// product no longer exists are dropped; duplicates are removed.
export async function hydrateRecommendations(
  items: RecommendationItem[],
  excludeId?: number,
): Promise<Product[]> {
  const unique = new Map<number, RecommendationItem>()
  for (const item of items) {
    if (item.product_id === excludeId) continue
    if (!unique.has(item.product_id)) unique.set(item.product_id, item)
  }
  const products = await Promise.all(
    [...unique.values()].map((item) => getProductById(item.product_id).catch(() => null)),
  )
  return products.filter((p): p is Product => p != null)
}
