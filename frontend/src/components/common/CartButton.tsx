import { Link } from 'react-router-dom'
import { ShoppingCart } from 'lucide-react'
import { useCart } from '@/context/CartContext'
import { cn } from '@/lib/utils'

interface CartButtonProps {
  className?: string
  dark?: boolean
}

export function CartButton({ className, dark = false }: CartButtonProps) {
  const { count } = useCart()
  return (
    <Link
      to="/cart"
      aria-label={`Cart, ${count} items`}
      className={cn(
        'relative flex h-10 w-10 items-center justify-center rounded-full transition-colors',
        dark ? 'text-white hover:bg-white/10' : 'text-ink-700 hover:bg-ink-100',
        className,
      )}
    >
      <ShoppingCart className="h-5 w-5" />
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  )
}
