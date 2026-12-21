import { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { searchProducts, type SearchQuery } from '@/services/search'
import { getAllProducts } from '@/services/products'
import type { Product } from '@/types'

export interface CatalogueState {
  products: Product[]
  totalElements: number
  totalPages: number
  page: number // 0-based
  size: number
  loading: boolean
  error: string | null
  usingFallback: boolean
  reload: () => void
}

interface ClientFilters {
  q?: string
  category?: string
  minPrice?: number
  maxPrice?: number
  inStock?: boolean
  sortBy?: SearchQuery['sortBy']
  sortDirection?: 'asc' | 'desc'
}

// Fallback catalogue fetch is cached for the session — filter/pagination
// changes reuse it instead of re-downloading the whole catalog.
let allProductsPromise: Promise<Product[]> | null = null
function loadAllProducts(): Promise<Product[]> {
  allProductsPromise ??= getAllProducts().catch((e) => {
    allProductsPromise = null // allow retry after a transient failure
    throw e
  })
  return allProductsPromise
}

function applyClientFilters(products: Product[], f: ClientFilters): Product[] {
  const q = f.q?.trim().toLowerCase()
  let list = products.filter((p) => {
    if (f.category && p.category !== f.category) return false
    if (q && !p.name.toLowerCase().includes(q) && !(p.description ?? '').toLowerCase().includes(q)) return false
    if (f.minPrice != null && p.price < f.minPrice) return false
    if (f.maxPrice != null && p.price > f.maxPrice) return false
    if (f.inStock === true && !(p.stockQuantity > 0)) return false
    return true
  })
  const dir = f.sortDirection === 'desc' ? -1 : 1
  switch (f.sortBy) {
    case 'price':
      list = [...list].sort((a, b) => (a.price - b.price) * dir)
      break
    case 'name':
      list = [...list].sort((a, b) => a.name.localeCompare(b.name) * dir)
      break
    case 'newest':
      // ProductResponse has no createdAt — id order is the closest proxy.
      list = [...list].sort((a, b) => (a.id - b.id) * dir)
      break
    default:
      break // 'relevance' / unspecified: keep catalog (id asc) order
  }
  return list
}

function isSearchUnavailable(e: unknown): boolean {
  // 503/500 from search-service, gateway routing failure, or network error —
  // anything that means "search path didn't answer", not a bad request (400).
  if (axios.isAxiosError(e)) {
    const status = e.response?.status
    return status == null || status >= 500
  }
  return false
}

export function useProductCatalogue(query: SearchQuery, enabled = true): CatalogueState {
  const [state, setState] = useState<Omit<CatalogueState, 'reload'>>({
    products: [],
    totalElements: 0,
    totalPages: 0,
    page: query.page ?? 0,
    size: query.size ?? 12,
    loading: true,
    error: null,
    usingFallback: false,
  })
  const seq = useRef(0)

  const load = useCallback(async () => {
    if (!enabled) {
      setState((s) => ({ ...s, loading: false }))
      return
    }
    const id = ++seq.current
    setState((s) => ({ ...s, loading: true, error: null }))
    const page = query.page ?? 0
    const size = query.size ?? 12
    try {
      const res = await searchProducts(query)
      if (seq.current !== id) return
      setState({
        products: res.content,
        totalElements: res.totalElements,
        totalPages: res.totalPages,
        page: res.page,
        size: res.size,
        loading: false,
        error: null,
        usingFallback: false,
      })
    } catch (e) {
      if (!isSearchUnavailable(e)) {
        if (seq.current === id) {
          setState((s) => ({ ...s, loading: false, error: 'Failed to load products. Please try again.' }))
        }
        return
      }
      // Graceful fallback: product-service catalog + client-side filtering.
      // Logged once per failure so the degradation is visible, not silent.
      console.warn('[catalogue] search-service unavailable — falling back to product-service')
      try {
        const all = await loadAllProducts()
        if (seq.current !== id) return
        const filtered = applyClientFilters(all, query)
        const totalPages = Math.max(1, Math.ceil(filtered.length / size))
        const safePage = Math.min(page, totalPages - 1)
        setState({
          products: filtered.slice(safePage * size, safePage * size + size),
          totalElements: filtered.length,
          totalPages,
          page: safePage,
          size,
          loading: false,
          error: null,
          usingFallback: true,
        })
      } catch {
        if (seq.current === id) {
          setState((s) => ({ ...s, loading: false, error: 'Catalog is unavailable right now. Please try again later.' }))
        }
      }
    }
  }, [query, enabled]) // eslint-disable-line react-hooks/exhaustive-deps -- query is a memoized object upstream

  useEffect(() => {
    void load()
  }, [load])

  return { ...state, reload: load }
}
