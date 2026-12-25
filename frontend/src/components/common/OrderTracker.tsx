import type { CSSProperties } from 'react'
import { CheckCircle2, Truck, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatDate } from '@/utils/format'

// Animated delivery tracker shown on the order detail page. Delivery
// takes ~3 days: Order placed → Confirmed → Shipped → Delivered. The
// truck drives the road left→right and parks at the current milestone;
// DELIVERED parks at the end. Real milestone timestamps from
// order-service are shown under each stop, falling back to the
// expected date (order date + N days).

const STEPS = [
  { label: 'Order placed' },
  { label: 'Confirmed' },
  { label: 'Shipped' },
  { label: 'Delivered' },
] as const

// How far along the route each status reaches (0-3 milestone index).
function reachedIndex(status: string): number {
  switch (status) {
    case 'DELIVERED': return 3
    case 'SHIPPED': return 2
    case 'CONFIRMED':
    case 'PROCESSING':
    case 'CANCEL_REQUESTED': return 1
    default: return 0 // PENDING, PAYMENT_PENDING, PAYMENT_FAILED, CANCELLED
  }
}

function statusLabel(reached: number): string {
  return ['Order placed', 'Order confirmed', 'Out for delivery', 'Delivered'][reached]
}

const DAY_MS = 24 * 60 * 60 * 1000

function addDays(iso: string, days: number): string {
  return new Date(new Date(iso).getTime() + days * DAY_MS).toISOString()
}

// Actual milestone timestamp when order-service has stamped it, else the
// scheduled date (order date + N days) for the 3-day delivery promise.
function milestoneDate(
  actual: string | null | undefined,
  createdAt: string | undefined,
  dayOffset: number,
): string | null {
  if (actual) return actual
  return createdAt ? addDays(createdAt, dayOffset) : null
}

export function OrderTracker({
  status,
  createdAt,
  confirmedAt,
  shippedAt,
  deliveredAt,
  cancelledAt,
}: {
  status: string
  createdAt?: string
  confirmedAt?: string | null
  shippedAt?: string | null
  deliveredAt?: string | null
  cancelledAt?: string | null
}) {
  const reached = reachedIndex(status)
  const delivered = status === 'DELIVERED'
  const cancelled = status === 'CANCELLED'
  const failed = status === 'PAYMENT_FAILED'
  const cancelRequested = status === 'CANCEL_REQUESTED'
  const moving = !delivered && !cancelled

  // Dates shown under each milestone: placed = order date, confirmed =
  // confirmed stamp, shipped = shipped stamp, delivered = delivered
  // stamp (falling back to the expected createdAt + N days).
  const milestoneDates = [
    milestoneDate(null, createdAt, 0),
    milestoneDate(confirmedAt, createdAt, 1),
    milestoneDate(shippedAt, createdAt, 2),
    milestoneDate(deliveredAt, createdAt, 3),
  ]

  // Estimated delivery = order date + 3 days (or the real delivered stamp).
  const eta = milestoneDates[3] ? formatDate(milestoneDates[3]) : null

  return (
    <section className="mt-6 rounded-2xl border border-ink-200 bg-white p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-bold text-ink-900">
          <Truck className="h-4 w-4 text-brand-600" /> Delivery tracking
        </h2>
        <div className="flex items-center gap-3">
          <span className={cn(
            'rounded-full px-2.5 py-0.5 text-xs font-semibold',
            delivered && 'bg-brand-100 text-brand-800',
            cancelled && 'bg-red-100 text-red-800',
            failed && 'bg-red-100 text-red-800',
            cancelRequested && 'bg-violet-100 text-violet-800',
            moving && !cancelRequested && 'bg-amber-100 text-amber-800',
          )}>
            {delivered && 'Delivered'}
            {cancelled && 'Cancelled'}
            {failed && 'Payment failed'}
            {cancelRequested && 'Cancellation pending'}
            {moving && !cancelRequested && statusLabel(reached)}
          </span>
          {eta && !delivered && !cancelled && (
            <span className="text-xs text-ink-400">Est. delivery {eta}</span>
          )}
          {deliveredAt && delivered && (
            <span className="text-xs text-brand-700">Delivered {formatDate(deliveredAt)}</span>
          )}
        </div>
      </div>

      {/* Route — road row (asphalt, lane dashes, dots, truck) then a
          separate label row so text never sits on the road. px-5 insets
          the bar so edge labels stay inside the card. */}
      <div className="px-5">
      <div className="relative mt-8 h-16">
        {/* Road surface */}
        <div className="absolute left-0 right-0 top-7 h-2.5 -translate-y-1/2 rounded-full bg-ink-500" />
        {/* Lane dashes */}
        <div className="absolute left-2 right-2 top-7 h-0.5 -translate-y-1/2 rounded-full bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.9)_0px,rgba(255,255,255,0.9)_12px,transparent_12px,transparent_24px)]" />
        {/* Progress fill */}
        <div
          className={cn('absolute left-0 top-7 z-[5] h-1.5 -translate-y-1/2 rounded-full transition-all duration-700',
            cancelled ? 'bg-red-400' : 'bg-brand-500')}
          style={{ width: `${(reached / 3) * 100}%` }}
        />

        {/* Milestone dots on the road — the one the truck is parked on
            stays hidden behind it */}
        {STEPS.map((s, i) => {
          const done = i <= reached && !cancelled
          const underTruck = i === reached && !cancelled
          return (
            <span
              key={s.label}
              className={cn(
                'absolute top-7 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-4 ring-white transition-all',
                underTruck && 'scale-0 opacity-0',
                done ? 'bg-brand-500' : 'bg-ink-300',
              )}
              style={{ left: `${(i / 3) * 100}%` }}
            />
          )
        })}

        {/* Truck with package — badge center sits exactly on the road
            (top-1.5 + half of h-11 = top-7), drives to the green frontier */}
        <div
          className={cn('absolute top-1.5 z-10 -translate-x-1/2', moving && 'order-truck-moving')}
          style={
            moving
              ? ({ '--truck-end': `${Math.min(94, (reached / 3) * 100)}%` } as CSSProperties)
              : { left: delivered ? '94%' : '4%' }
          }
        >
          <div className={cn(
            'flex h-11 w-16 items-center justify-center rounded-2xl shadow-md ring-4 ring-white transition-colors',
            delivered && 'bg-brand-600 text-white',
            cancelled && 'bg-ink-300 text-white',
            failed && 'bg-amber-400 text-white',
            moving && !delivered && !cancelled && !failed && 'bg-brand-600 text-white',
          )}>
            {delivered ? <CheckCircle2 className="h-5 w-5" /> : <Truck className="h-5 w-7 scale-x-125" />}
          </div>
          {/* Wheels hint */}
          <div className="mx-auto -mt-0.5 h-1.5 w-12 rounded-full bg-ink-900/80" />
        </div>
      </div>

      {/* Labels — milestone name + expected/actual date, below the track */}
      <div className="relative mt-1 h-12">
        {STEPS.map((s, i) => {
          const done = i <= reached && !cancelled
          const date = milestoneDates[i]
          return (
            <span
              key={s.label}
              className={cn(
                'absolute block w-16 -translate-x-1/2 text-center text-[11px] font-medium leading-tight',
                done ? 'text-ink-800' : 'text-ink-400',
              )}
              style={{ left: `${(i / 3) * 100}%` }}
            >
              {s.label}
              {date && (
                <span className="block text-[10px] font-normal text-ink-400">
                  {formatDate(date)}
                </span>
              )}
            </span>
          )
        })}
      </div>
      </div>

      {cancelled && (
        <p className="mt-4 flex items-center gap-1.5 text-xs text-red-600">
          <XCircle className="h-3.5 w-3.5" /> This order was cancelled
          {cancelledAt ? ` on ${formatDate(cancelledAt)}` : ''} — reserved stock has been released.
        </p>
      )}
      {moving && reached === 0 && (
        <p className="mt-4 text-xs text-ink-400">Your order is placed and being prepared for dispatch.</p>
      )}
      {moving && reached === 1 && (
        <p className="mt-4 text-xs text-ink-400">Order confirmed — being packed for shipment.</p>
      )}
      {moving && reached === 2 && (
        <p className="mt-4 text-xs text-ink-400">Out for delivery — your package should arrive within 3 days of ordering.</p>
      )}
    </section>
  )
}
