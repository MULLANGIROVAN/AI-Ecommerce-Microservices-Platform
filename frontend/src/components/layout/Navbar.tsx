import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { Menu, X, PackageSearch, Sparkles, Headset, Heart } from 'lucide-react'
import { Logo } from '@/components/common/Logo'
import { SUPPORT_CHAT_EVENT } from '@/components/common/SupportChat'
import { SearchBar } from '@/components/common/SearchBar'
import { CartButton } from '@/components/common/CartButton'
import { WishlistButton } from '@/components/common/WishlistButton'
import { UserMenu } from '@/components/common/UserMenu'
import { NotificationBell } from '@/components/common/NotificationBell'
import { cn } from '@/lib/utils'

const NAV_LINKS = [
  { to: '/products', label: 'Shop' },
  { to: '/products?category=Electronics', label: 'Electronics' },
  { to: '/products?category=Home', label: 'Home' },
  { to: '/products?category=Fashion', label: 'Fashion' },
  { to: '/orders', label: 'Orders' },
]

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [query, setQuery] = useState('')
  const navigate = useNavigate()

  const onSearch = () => {
    navigate(query.trim() ? `/products?q=${encodeURIComponent(query.trim())}` : '/products')
  }

  const openSupport = () => window.dispatchEvent(new Event(SUPPORT_CHAT_EVENT))

  return (
    <header className="sticky top-0 z-50 border-b border-ink-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <Logo />

        {/* Desktop search */}
        <div className="hidden flex-1 justify-center md:flex">
          <SearchBar value={query} onChange={setQuery} onSubmit={onSearch} />
        </div>

        <nav className="ml-auto hidden items-center gap-1 lg:flex">
          <NavLink
            to="/products"
            className={({ isActive }) =>
              cn('rounded-full px-3 py-2 text-sm font-medium transition-colors',
                isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-600 hover:bg-ink-100')
            }
          >
            Shop
          </NavLink>
          <Link
            to="/products?sort=recommended"
            className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-ink-600 transition-colors hover:bg-ink-100"
          >
            <Sparkles className="h-4 w-4 text-brand-600" />
            Recommended
          </Link>
          <button
            type="button"
            onClick={openSupport}
            className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-ink-600 transition-colors hover:bg-ink-100"
          >
            <Headset className="h-4 w-4 text-brand-600" />
            Support
          </button>
          <NotificationBell />
          <WishlistButton />
          <UserMenu />
          <CartButton />
        </nav>

        {/* Mobile controls */}
        <div className="ml-auto flex items-center gap-1 md:hidden">
          <NotificationBell />
          <WishlistButton />
          <CartButton />
          <button
            type="button"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMobileOpen((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink-700 hover:bg-ink-100"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile search + menu */}
      {mobileOpen && (
        <div className="border-t border-ink-100 bg-white px-4 pb-4 pt-3 md:hidden">
          <SearchBar value={query} onChange={setQuery} onSubmit={() => { onSearch(); setMobileOpen(false) }} className="mb-3" />
          <nav className="flex flex-col gap-1">
            {NAV_LINKS.map((l) => (
              <Link
                key={l.label}
                to={l.to}
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-ink-700 hover:bg-ink-100"
              >
                <PackageSearch className="h-4 w-4 text-ink-400" />
                {l.label}
              </Link>
            ))}
            <Link
              to="/wishlist"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-ink-700 hover:bg-ink-100"
            >
              <Heart className="h-4 w-4 text-red-500" />
              Wishlist
            </Link>
            <button
              type="button"
              onClick={() => { openSupport(); setMobileOpen(false) }}
              className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-ink-700 hover:bg-ink-100"
            >
              <Headset className="h-4 w-4 text-brand-600" />
              Customer Support
            </button>
            <Link
              to="/login"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-brand-700 hover:bg-brand-50"
            >
              Sign in / Register
            </Link>
          </nav>
        </div>
      )}
    </header>
  )
}
