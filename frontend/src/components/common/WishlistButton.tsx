import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { useWishlist } from '@/context/WishlistContext'
import { cn } from '@/lib/utils'

interface WishlistButtonProps {
  className?: string
  dark?: boolean
}

export function WishlistButton({ className, dark = false }: WishlistButtonProps) {
  const { count } = useWishlist()
  return (
    <Link
      to="/wishlist"
      aria-label={`Wishlist, ${count} items`}
      className={cn(
        'relative flex h-10 w-10 items-center justify-center rounded-full transition-colors',
        dark ? 'text-white hover:bg-white/10' : 'text-ink-700 hover:bg-ink-100',
        className,
      )}
    >
      <Heart className="h-5 w-5" />
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  )
}
