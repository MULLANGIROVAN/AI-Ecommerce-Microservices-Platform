import api from './api'
import type { Product } from '@/types'

// Search Service contract (verified against SearchController):
//   GET /api/search/products?q&category&minPrice&maxPrice&inStock
//       &sortBy&sortDirection&page&size
//     sortBy ∈ {relevance, price, name, newest}; sortDirection ∈ {asc, desc}
//     page is 0-based. Response: {content, page, size, totalElements, totalPages}
//   GET /api/search/products/{id} -> ProductDocument | 404
//   GET /api/search/health        -> 200 UP | 503 DEGRADED (public via gateway)
// ProductDocument fields mirror ProductResponse (price is a JSON number either way).

export interface SearchQuery {
  q?: string
  category?: string
  minPrice?: number
  maxPrice?: number
  inStock?: boolean
  sortBy?: 'relevance' | 'price' | 'name' | 'newest'
  sortDirection?: 'asc' | 'desc'
  page?: number
  size?: number
}

export interface SearchPage {
  content: Product[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export async function searchProducts(query: SearchQuery = {}): Promise<SearchPage> {
  const res = await api.get<SearchPage>('/api/search/products', {
    params: {
      ...(query.q ? { q: query.q } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.minPrice != null ? { minPrice: query.minPrice } : {}),
      ...(query.maxPrice != null ? { maxPrice: query.maxPrice } : {}),
      ...(query.inStock != null ? { inStock: query.inStock } : {}),
      ...(query.sortBy ? { sortBy: query.sortBy } : {}),
      ...(query.sortDirection ? { sortDirection: query.sortDirection } : {}),
      page: query.page ?? 0,
      size: query.size ?? 12,
    },
  })
  return res.data
}

export async function isSearchAvailable(): Promise<boolean> {
  try {
    const res = await api.get('/api/search/health', { timeout: 4000 })
    return res.status === 200
  } catch {
    return false
  }
}
