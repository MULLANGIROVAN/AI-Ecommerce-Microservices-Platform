import { useState } from 'react'
import { Search } from 'lucide-react'
import { getPayment } from '@/services/payments'
import { normalizeError } from '@/services/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatPrice, formatDate } from '@/utils/format'
import type { Payment } from '@/types'

// The only admin-accessible payment read is GET /api/payments/{id}
// (owner or ADMIN). There is NO list-all endpoint, so this is a per-ID
// lookup, not a monitoring dashboard.
export function AdminPayments() {
  const [id, setId] = useState('')
  const [payment, setPayment] = useState<Payment | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const lookup = async () => {
    const trimmed = id.trim()
    if (!trimmed) return
    setLoading(true)
    setError(null)
    setPayment(null)
    try {
      const found = await getPayment(trimmed)
      if (!found) {
        setError('Payment not found or not accessible.')
      } else {
        setPayment(found)
      }
    } catch (e) {
      setError(normalizeError(e).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
        <p className="text-sm font-semibold text-amber-800">Simulation / test mode</p>
        <p className="mt-1 text-sm text-amber-700">
          Payments run through the simulated provider — no real money is charged.
          The service exposes no admin list endpoint; look up a payment by its ID.
        </p>
      </div>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <Input
            placeholder="Payment ID (UUID)…"
            className="pl-9 font-mono"
            value={id}
            onChange={(e) => setId(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && lookup()}
          />
        </div>
        <Button onClick={lookup} disabled={loading || !id.trim()}>
          {loading ? 'Looking up…' : 'Look up'}
        </Button>
      </div>
      {error && <p className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</p>}

      {payment && (
        <div className="rounded-xl border border-ink-200 bg-white p-5">
          <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            <div><dt className="text-xs font-semibold uppercase text-ink-400">Payment ID</dt><dd className="mt-0.5 font-mono text-xs">{payment.id}</dd></div>
            <div><dt className="text-xs font-semibold uppercase text-ink-400">Order ID</dt><dd className="mt-0.5 font-mono text-xs">{payment.orderId}</dd></div>
            <div><dt className="text-xs font-semibold uppercase text-ink-400">Customer</dt><dd className="mt-0.5">{payment.userEmail}</dd></div>
            <div><dt className="text-xs font-semibold uppercase text-ink-400">Amount</dt><dd className="mt-0.5 font-semibold">{formatPrice(Number(payment.amount))} {payment.currency}</dd></div>
            <div><dt className="text-xs font-semibold uppercase text-ink-400">Status</dt><dd className="mt-0.5">{payment.status}</dd></div>
            <div><dt className="text-xs font-semibold uppercase text-ink-400">Provider</dt><dd className="mt-0.5">{payment.provider}{payment.simulated ? ' (simulated)' : ''}</dd></div>
            {payment.providerPaymentId && <div><dt className="text-xs font-semibold uppercase text-ink-400">Provider ref</dt><dd className="mt-0.5 font-mono text-xs">{payment.providerPaymentId}</dd></div>}
            {payment.failureReason && <div><dt className="text-xs font-semibold uppercase text-ink-400">Failure reason</dt><dd className="mt-0.5 text-red-600">{payment.failureReason}</dd></div>}
            <div><dt className="text-xs font-semibold uppercase text-ink-400">Created</dt><dd className="mt-0.5">{formatDate(payment.createdAt)}</dd></div>
          </dl>
        </div>
      )}
    </div>
  )
}
