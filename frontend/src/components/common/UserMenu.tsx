import { Link } from 'react-router-dom'
import { CircleUserRound, LogOut } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { cn } from '@/lib/utils'

interface UserMenuProps {
  className?: string
  dark?: boolean
}

export function UserMenu({ className, dark = false }: UserMenuProps) {
  const { isAuthenticated, user, logout } = useAuth()
  const iconColor = dark ? 'text-white hover:bg-white/10' : 'text-ink-700 hover:bg-ink-100'

  if (!isAuthenticated) {
    return (
      <Link
        to="/login"
        className={cn('flex h-10 items-center gap-2 rounded-full px-3 text-sm font-medium transition-colors', iconColor, className)}
      >
        <CircleUserRound className="h-5 w-5" />
        <span className="hidden sm:inline">Sign in</span>
      </Link>
    )
  }

  return (
    <div className={cn('flex items-center gap-1', className)}>
      <Link to="/orders" className={cn('flex h-10 items-center rounded-full px-3 text-sm font-medium transition-colors', iconColor)}>
        Orders
      </Link>
      <Link to="/profile" aria-label="Profile" className={cn('flex h-10 w-10 items-center justify-center rounded-full transition-colors', iconColor)} title={user?.email}>
        <CircleUserRound className="h-5 w-5" />
      </Link>
      {user?.role === 'ADMIN' && (
        <Link to="/admin" className={cn('flex h-10 items-center rounded-full px-3 text-sm font-medium transition-colors', iconColor)}>
          Admin
        </Link>
      )}
      <button
        type="button"
        onClick={logout}
        aria-label="Sign out"
        title="Sign out"
        className={cn('flex h-10 w-10 items-center justify-center rounded-full transition-colors', iconColor)}
      >
        <LogOut className="h-5 w-5" />
      </button>
    </div>
  )
}
