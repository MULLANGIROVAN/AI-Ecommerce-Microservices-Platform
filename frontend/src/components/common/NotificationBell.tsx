import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, ChevronRight } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useNotifications } from '@/hooks/useNotifications'
import { formatDate } from '@/utils/format'
import type { AppNotification } from '@/types'

const statusStyle: Record<string, string> = {
  SENT: 'bg-emerald-100 text-emerald-700',
  FAILED: 'bg-red-100 text-red-700',
  PENDING: 'bg-amber-100 text-amber-700',
  PROCESSING: 'bg-blue-100 text-blue-700',
}

function BellItem({ n }: { n: AppNotification }) {
  const inner = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-ink-900 line-clamp-1">{n.subject}</p>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusStyle[n.status] ?? 'bg-ink-100 text-ink-600'}`}>
          {n.status}
        </span>
      </div>
      <p className="mt-0.5 text-xs text-ink-500 line-clamp-2">{n.message}</p>
      <p className="mt-1 text-[11px] text-ink-400">
        {n.channel} · {formatDate(n.createdAt)}
        {n.orderId && ' · order linked'}
      </p>
    </>
  )
  return n.orderId ? (
    <Link to={`/orders/${n.orderId}`} className="block rounded-lg px-3 py-2.5 hover:bg-ink-50">
      {inner}
    </Link>
  ) : (
    <div className="px-3 py-2.5">{inner}</div>
  )
}

export function NotificationBell() {
  const { isAuthenticated, user } = useAuth()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const { items, loading, error } = useNotifications(isAuthenticated ? user?.email : undefined, 5)

  // Close on outside click.
  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  if (!isAuthenticated) return null

  // No unread concept in the backend — the bell shows no count badge.
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Notifications"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative flex h-10 w-10 items-center justify-center rounded-full text-ink-700 transition-colors hover:bg-ink-100"
      >
        <Bell className="h-5 w-5" />
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-80 rounded-xl border border-ink-200 bg-white shadow-xl sm:w-96">
          <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3">
            <p className="text-sm font-bold text-ink-900">Notifications</p>
            <Link to="/notifications" onClick={() => setOpen(false)} className="flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
              View all <ChevronRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="max-h-96 overflow-y-auto p-1.5">
            {loading && items.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-ink-400">Loading…</p>
            ) : error ? (
              <p className="px-3 py-6 text-center text-sm text-ink-400">Notifications unavailable.</p>
            ) : items.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-ink-400">No notifications yet.</p>
            ) : (
              items.map((n) => <BellItem key={n.id} n={n} />)
            )}
          </div>
        </div>
      )}
    </div>
  )
}
