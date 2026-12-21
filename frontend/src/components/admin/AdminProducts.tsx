import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Plus, Pencil, Trash2, Search, X } from 'lucide-react'
import {
  getProducts, getCategories, searchProductsByName,
  createProduct, updateProduct, deleteProduct,
  type ProductRequest,
} from '@/services/products'
import { Loading } from '@/components/common/Loading'
import { ErrorState } from '@/components/common/ErrorState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { normalizeError } from '@/services/api'
import { formatPrice, formatDate } from '@/utils/format'
import type { Product, PagedResponse } from '@/types'

const productSchema = z.object({
  name: z.string().min(1, 'Name is required').max(150, 'Max 150 characters'),
  description: z.string().optional(),
  price: z.coerce.number().positive('Price must be greater than 0'),
  stockQuantity: z.coerce.number().int('Whole number').min(0, 'Cannot be negative'),
  category: z.string().min(1, 'Category is required'),
  imageUrl: z.string().url('Enter a valid URL').optional().or(z.literal('')),
})
type ProductFormInput = z.input<typeof productSchema>
type ProductFormData = z.output<typeof productSchema>

export function AdminProducts() {
  const [data, setData] = useState<PagedResponse<Product> | null>(null)
  const [categories, setCategories] = useState<string[]>([])
  const [page, setPage] = useState(0)
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const [searchResults, setSearchResults] = useState<Product[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Create/edit modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null)
  const [deleting, setDeleting] = useState(false)

  const { register, handleSubmit, reset, formState: { errors } } = useForm<
    ProductFormInput, unknown, ProductFormData
  >({
    resolver: zodResolver(productSchema),
  })

  const load = () => {
    setLoading(true)
    setError(null)
    getProducts({ page, size: 10, sort: 'id,desc' })
      .then(setData)
      .catch(() => setError('Could not load products.'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    getCategories().then(setCategories).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page])

  const runSearch = (name: string) => {
    setSearch(name)
    if (!name.trim()) { setSearchResults(null); return }
    searchProductsByName(name.trim())
      .then(setSearchResults)
      .catch(() => setSearchResults([]))
  }

  const openCreate = () => {
    setEditing(null)
    setFormError(null)
    reset({ name: '', description: '', price: 0, stockQuantity: 0, category: categories[0] ?? '', imageUrl: '' })
    setModalOpen(true)
  }

  const openEdit = (p: Product) => {
    setEditing(p)
    setFormError(null)
    reset({
      name: p.name,
      description: p.description ?? '',
      price: p.price,
      stockQuantity: p.stockQuantity,
      category: p.category,
      imageUrl: p.imageUrl ?? '',
    })
    setModalOpen(true)
  }

  const onSubmit = async (form: ProductFormData) => {
    setSubmitting(true)
    setFormError(null)
    const body: ProductRequest = {
      name: form.name.trim(),
      description: form.description?.trim() || undefined,
      price: Number(form.price),
      stockQuantity: Math.trunc(Number(form.stockQuantity)),
      category: form.category,
      imageUrl: form.imageUrl?.trim() || undefined,
    }
    try {
      if (editing) await updateProduct(editing.id, body)
      else await createProduct(body)
      setModalOpen(false)
      setNotice(editing ? 'Product updated.' : 'Product created.')
      load()
    } catch (e) {
      setFormError(normalizeError(e).message)
    } finally {
      setSubmitting(false)
    }
  }

  const doDelete = async () => {
    if (!confirmDelete) return
    setDeleting(true)
    try {
      await deleteProduct(confirmDelete.id)
      setConfirmDelete(null)
      setNotice('Product deleted.')
      load()
    } catch (e) {
      setError(normalizeError(e).message)
      setConfirmDelete(null)
    } finally {
      setDeleting(false)
    }
  }

  const visible = searchResults ?? data?.content ?? []
  const filtered = category
    ? visible.filter((p) => p.category === category)
    : visible

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-52 flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <Input
            placeholder="Search products by name…"
            className="pl-9"
            value={search}
            onChange={(e) => runSearch(e.target.value)}
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-10 rounded-lg border border-ink-300 bg-white px-3 text-sm text-ink-800"
        >
          <option value="">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> New product
        </Button>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {notice}
          <button onClick={() => setNotice(null)} aria-label="Dismiss"><X className="h-4 w-4" /></button>
        </div>
      )}

      {loading ? (
        <Loading label="Loading products…" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-ink-200 bg-white px-6 py-12 text-center text-sm text-ink-500">
          No products found.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-ink-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-ink-200 bg-ink-50 text-left text-xs font-semibold uppercase tracking-wider text-ink-500">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-ink-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {p.imageUrl ? (
                          <img src={p.imageUrl} alt="" className="h-9 w-9 rounded-lg object-cover" />
                        ) : (
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink-100 text-xs text-ink-400">#{p.id}</div>
                        )}
                        <div>
                          <p className="font-medium text-ink-900">{p.name}</p>
                          <p className="text-xs text-ink-400">ID {p.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink-600">{p.category}</td>
                    <td className="px-4 py-3 text-right font-medium">{formatPrice(p.price)}</td>
                    <td className="px-4 py-3 text-right">
                      <span className={p.stockQuantity <= 0 ? 'font-semibold text-red-600' : p.stockQuantity < 10 ? 'font-semibold text-amber-600' : 'text-ink-700'}>
                        {p.stockQuantity}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-ink-500">{p.createdAt ? formatDate(p.createdAt) : '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(p)} aria-label="Edit">
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => setConfirmDelete(p)} aria-label="Delete">
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data && data.totalPages > 1 && !searchResults && (
            <div className="flex items-center justify-between border-t border-ink-200 px-4 py-3 text-sm">
              <span className="text-ink-500">Page {data.number + 1} of {data.totalPages} · {data.totalElements} products</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
                <Button variant="outline" size="sm" disabled={page + 1 >= data.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create/Edit modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/50 p-4" onClick={() => !submitting && setModalOpen(false)}>
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-ink-900">{editing ? 'Edit product' : 'New product'}</h2>
              <button onClick={() => setModalOpen(false)} aria-label="Close"><X className="h-5 w-5 text-ink-400" /></button>
            </div>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-700">Name *</label>
                <Input {...register('name')} />
                {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-700">Description</label>
                <textarea
                  {...register('description')}
                  rows={3}
                  className="flex w-full rounded-lg border border-ink-300 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-ink-700">Price (₹) *</label>
                  <Input type="number" step="0.01" min="0.01" {...register('price')} />
                  {errors.price && <p className="mt-1 text-xs text-red-600">{errors.price.message}</p>}
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-ink-700">Stock *</label>
                  <Input type="number" step="1" min="0" {...register('stockQuantity')} />
                  {errors.stockQuantity && <p className="mt-1 text-xs text-red-600">{errors.stockQuantity.message}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-ink-700">Category *</label>
                  <Input list="admin-categories" {...register('category')} placeholder="e.g. Electronics" />
                  <datalist id="admin-categories">
                    {categories.map((c) => <option key={c} value={c} />)}
                  </datalist>
                  {errors.category && <p className="mt-1 text-xs text-red-600">{errors.category.message}</p>}
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-ink-700">Image URL</label>
                  <Input type="url" placeholder="https://…" {...register('imageUrl')} />
                  {errors.imageUrl && <p className="mt-1 text-xs text-red-600">{errors.imageUrl.message}</p>}
                </div>
              </div>
              {formError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)} disabled={submitting}>Cancel</Button>
                <Button type="submit" disabled={submitting}>{submitting ? 'Saving…' : editing ? 'Save changes' : 'Create product'}</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/50 p-4" onClick={() => !deleting && setConfirmDelete(null)}>
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold text-ink-900">Delete product?</h2>
            <p className="mt-2 text-sm text-ink-600">
              <strong>{confirmDelete.name}</strong> will be permanently removed. This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirmDelete(null)} disabled={deleting}>Cancel</Button>
              <Button variant="destructive" onClick={doDelete} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
