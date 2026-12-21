import { useCallback, useEffect, useRef, useState } from 'react'
import { getMyNotifications } from '@/services/notifications'
import { normalizeError } from '@/services/api'
import type { AppNotification, NotificationPage } from '@/types'

const POLL_MS = 60_000

// Fetches the caller's notification history. `email` scopes all state so
// account switches can never leak another user's notifications; polling is
// conservative (60s), pauses on hidden tabs, and is guarded against
// overlapping requests. Notification failures never propagate — callers
// decide how to render the error.
export function useNotifications(email: string | undefined, size = 20) {
  const [data, setData] = useState<NotificationPage | null>(null)
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const inflight = useRef(false)

  const load = useCallback(async (p = page, silent = false) => {
    if (!email || inflight.current) return
    inflight.current = true
    if (!silent) setLoading(true)
    try {
      const res = await getMyNotifications(p, size)
      setData(res)
      setError(null)
    } catch (e) {
      setError(normalizeError(e).message)
    } finally {
      inflight.current = false
      setLoading(false)
    }
  }, [email, page, size])

  // Initial load + page changes.
  useEffect(() => {
    setData(null)
    load(page)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email, page])

  // Conservative polling — only while the tab is visible.
  useEffect(() => {
    if (!email) return
    const tick = () => {
      if (document.visibilityState === 'visible') load(page, true)
    }
    const id = setInterval(tick, POLL_MS)
    const onVisible = () => { if (document.visibilityState === 'visible') load(page, true) }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [email, page, load])

  return { data, loading, error, reload: () => load(page), setPage, page, items: data?.content ?? ([] as AppNotification[]) }
}
