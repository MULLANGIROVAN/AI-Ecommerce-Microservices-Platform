import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

interface LoadingProps {
  label?: string
  className?: string
  fullPage?: boolean
}

export function Loading({ label = 'Loading…', className, fullPage = false }: LoadingProps) {
  const content = (
    <div className={cn('flex flex-col items-center justify-center gap-3 text-ink-500', className)}>
      <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
      <span className="text-sm">{label}</span>
    </div>
  )
  if (fullPage) {
    return <div className="flex min-h-[60vh] items-center justify-center">{content}</div>
  }
  return content
}
