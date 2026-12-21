import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, RotateCw } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useNotifications } from '@/hooks/useNotifications'
import { retryNotification } from '@/services/notifications'
import { Loading } from '@/components/common/Loading'
import { ErrorState } from '@/components/common/ErrorState'
import { Button } from '@/components/ui/button'
import { formatDate } from '@/utils/format'
import type { AppNotification } from '@/types'

const PAGE_SIZE = 10

const statusBadge = (s: AppNotification['status']) => {
  const tone =
    s === 'SENT' ? 'bg-emerald-100 text-emerald-700'
    : s === 'FAILED' ? 'bg-red-100 text-red-700'
    : s === 'PROCESSING' ? 'bg-blue-100 text-blue-700'
    : 'bg-amber-100 text-amber-700'
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{s}</span>
}

export function NotificationsPage() {
  const { isAuthenticated, user } = useAuth()
  const { data, loading, error, reload, setPage, page } = useNotifications(
    isAuthenticated ? user?.email : undefined, PAGE_SIZE,
  )
  const [busy, setBusy] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-24 text-center">
        <Bell className="mx-auto h-16 w-16 text-ink-300" />
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Sign in to view notifications</h1>
      </div>
    )
  }

  const retry = async (n: AppNotification) => {
    setBusy(n.id)
    setActionError(null)
    try {
      await retryNotification(n.id)
      reload()
    } catch {
      setActionError('Retry failed — please try again.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-ink-900">Notifications</h1>
        <p className="mt-1 text-sm text-ink-500">
          Order and payment updates delivered to your account. Status shows email delivery, not read state.
        </p>
      </div>

      {actionError && <p className="mb-4 rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">{actionError}</p>}

      {loading && !data ? (
        <Loading label="Loading notifications…" />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data || data.content.length === 0 ? (
        <div className="rounded-xl border border-ink-200 bg-white px-6 py-16 text-center">
          <Bell className="mx-auto h-10 w-10 text-ink-300" />
          <p className="mt-3 font-medium text-ink-900">No notifications yet</p>
          <p className="mt-1 text-sm text-ink-500">Order and payment updates will appear here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {data.content.map((n) => (
            <div key={n.id} className="rounded-xl border border-ink-200 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-ink-900">{n.subject}</p>
                    {statusBadge(n.status)}
                  </div>
                  <p className="mt-1.5 text-sm text-ink-600">{n.message}</p>
                  <p className="mt-2 text-xs text-ink-400">
                    {n.channel} · {formatDate(n.createdAt)}
                    {n.sentAt && ` · sent ${formatDate(n.sentAt)}`}
                    {n.retryCount > 0 && ` · ${n.retryCount} attempt${n.retryCount === 1 ? '' : 's'}`}
                  </p>
                  {n.errorMessage && (
                    <p className="mt-1 text-xs text-red-500">Delivery error: {n.errorMessage}</p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  {n.orderId && (
                    <Link to={`/orders/${n.orderId}`} className="text-xs font-medium text-brand-700 hover:underline">
                      View order →
                    </Link>
                  )}
                  {(n.status === 'FAILED' || n.status === 'PENDING') && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy === n.id}
                      onClick={() => retry(n)}
                    >
                      <RotateCw className={`h-3.5 w-3.5 ${busy === n.id ? 'animate-spin' : ''}`} />
                      Retry
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ))}

          {data.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-sm">
              <span className="text-ink-500">Page {data.page + 1} of {data.totalPages} · {data.totalElements} notifications</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
                <Button variant="outline" size="sm" disabled={page + 1 >= data.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
