import api from './api'
import type { PagedResponse, Product, ProductReview } from '@/types'

// Product Service contract (verified against ProductController/ProductResponse):
//   GET /api/products?page&size&sort&direction -> Spring Page<ProductResponse>
//   GET /api/products/{id}                    -> ProductResponse | 404
//   GET /api/products/search?name=            -> ProductResponse[] (unpaginated)
//   GET /api/products/category/{category}     -> ProductResponse[] (unpaginated)
// All GETs are public through the gateway. There is NO categories endpoint and
// NO server-side price/stock filter — callers must derive or filter client-side.

export interface ProductQuery {
  page?: number // 0-based, Spring convention
  size?: number
  sort?: string // e.g. "price,asc" | "name,desc" | "id,desc"
}

export async function getProducts(query: ProductQuery = {}): Promise<PagedResponse<Product>> {
  const res = await api.get<PagedResponse<Product>>('/api/products', {
    params: {
      page: query.page ?? 0,
      size: query.size ?? 12,
      ...(query.sort ? { sort: query.sort } : {}),
    },
  })
  return res.data
}

export async function getProductById(id: number): Promise<Product | null> {
  try {
    const res = await api.get<Product>(`/api/products/${id}`)
    return res.data
  } catch (e) {
    const status = (e as { response?: { status?: number } }).response?.status
    if (status === 404) return null
    throw e
  }
}

export async function searchProductsByName(name: string): Promise<Product[]> {
  const res = await api.get<Product[]>('/api/products/search', { params: { name } })
  return res.data
}

export async function getProductsByCategory(category: string): Promise<Product[]> {
  const res = await api.get<Product[]>(`/api/products/category/${encodeURIComponent(category)}`)
  return res.data
}

// --- Reviews (public reads; writes need any authenticated JWT) ---------

export async function getProductReviews(productId: number): Promise<ProductReview[]> {
  const res = await api.get<ProductReview[]>(`/api/products/${productId}/reviews`)
  return res.data
}

// One review per user per product — resubmitting updates the existing
// review server-side.
export async function upsertProductReview(
  productId: number,
  review: { rating: number; comment?: string },
): Promise<ProductReview> {
  const res = await api.post<ProductReview>(`/api/products/${productId}/reviews`, review)
  return res.data
}

export async function deleteProductReview(productId: number, reviewId: number): Promise<void> {
  await api.delete(`/api/products/${productId}/reviews/${reviewId}`)
}

// --- Admin operations (require role=ADMIN — enforced by gateway AND
// product-service's own JWT filter) ------------------------------------

export interface ProductRequest {
  name: string
  description?: string
  price: number
  stockQuantity: number
  category: string
  imageUrl?: string
}

export async function createProduct(request: ProductRequest): Promise<Product> {
  const res = await api.post<Product>('/api/products', request)
  return res.data
}

export async function updateProduct(id: number, request: ProductRequest): Promise<Product> {
  const res = await api.put<Product>(`/api/products/${id}`, request)
  return res.data
}

export async function deleteProduct(id: number): Promise<void> {
  await api.delete(`/api/products/${id}`)
}

// No categories endpoint exists — derive the list by paging through products.
// Cached for the session; catalog changes require a reload to appear.
let categoriesCache: string[] | null = null

export async function getCategories(): Promise<string[]> {
  if (categoriesCache) return categoriesCache
  const all = new Set<string>()
  let page = 0
  const size = 100
  // Safety bound: stop after 20 pages (~2000 products) to avoid runaway loops.
  for (let i = 0; i < 20; i++) {
    const res = await getProducts({ page, size, sort: 'id,asc' })
    for (const p of res.content) if (p.category) all.add(p.category)
    if (page + 1 >= res.totalPages) break
    page++
  }
  categoriesCache = [...all].sort((a, b) => a.localeCompare(b))
  return categoriesCache
}

// Fetch every product (bounded) — used ONLY by the catalogue fallback path
// when search-service is unavailable, so filters/pagination stay consistent.
export async function getAllProducts(maxPages = 20): Promise<Product[]> {
  const all: Product[] = []
  const size = 100
  for (let page = 0; page < maxPages; page++) {
    const res = await getProducts({ page, size, sort: 'id,asc' })
    all.push(...res.content)
    if (page + 1 >= res.totalPages) break
  }
  return all
}
