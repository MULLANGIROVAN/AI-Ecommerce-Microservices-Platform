import { Link } from 'lucide-react'
import { cn } from '@/lib/utils'

interface LogoProps {
  className?: string
  dark?: boolean
}

export function Logo({ className, dark = false }: LogoProps) {
  return (
    <Link
      to="/"
      className={cn('flex items-center gap-2 font-bold text-xl tracking-tight', className)}
      aria-label="AI Commerce home"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
        <Link className="h-4 w-4" />
      </span>
      <span className={dark ? 'text-white' : 'text-ink-900'}>
        AI<span className="text-brand-600">Commerce</span>
      </span>
    </Link>
  )
}
