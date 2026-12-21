import { Info } from 'lucide-react'

export function AdminUnsupported({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="rounded-xl border border-ink-200 bg-white p-8">
      <h2 className="text-lg font-bold text-ink-900">{title}</h2>
      <div className="mt-4 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <div>
          <p className="text-sm font-semibold text-amber-800">Not supported by the backend</p>
          <p className="mt-1 text-sm text-amber-700">{detail}</p>
        </div>
      </div>
    </div>
  )
}
