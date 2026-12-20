import { Link } from 'react-router-dom'
import { Logo } from '@/components/common/Logo'
import { AtSign, Globe, MessageCircle, Rss } from 'lucide-react'

const COLUMNS = [
  {
    title: 'Shop',
    links: [
      { to: '/products?category=Electronics', label: 'Electronics' },
      { to: '/products?category=Home', label: 'Home & Living' },
      { to: '/products?category=Fashion', label: 'Fashion' },
      { to: '/products', label: 'All Products' },
    ],
  },
  {
    title: 'Account',
    links: [
      { to: '/orders', label: 'My Orders' },
      { to: '/profile', label: 'Profile' },
      { to: '/cart', label: 'Cart' },
      { to: '/checkout', label: 'Checkout' },
    ],
  },
  {
    title: 'Company',
    links: [
      { to: '/admin', label: 'Admin' },
      { to: '/', label: 'About' },
      { to: '/', label: 'Contact' },
    ],
  },
]

const CURRENT_YEAR = new Date().getFullYear()

const SOCIALS = [
  { icon: Globe, label: 'Website' },
  { icon: AtSign, label: 'Social' },
  { icon: MessageCircle, label: 'Community' },
  { icon: Rss, label: 'Blog' },
]

export function Footer() {
  return (
    <footer className="mt-16 border-t border-ink-200 bg-ink-950 text-ink-300">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div>
          <Logo dark />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-ink-400">
            AI-powered commerce — personalized recommendations, smart search, and seamless checkout.
          </p>
          <div className="mt-6 flex gap-2">
            {SOCIALS.map(({ icon: Icon, label }) => (
              <a
                key={label}
                href="#"
                aria-label={label}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-ink-300 transition-colors hover:bg-brand-600 hover:text-white"
              >
                <Icon className="h-4 w-4" />
              </a>
            ))}
          </div>
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title}>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">{col.title}</h3>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((l) => (
                <li key={l.label}>
                  <Link to={l.to} className="text-sm text-ink-400 transition-colors hover:text-brand-400">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-ink-500">
        © {CURRENT_YEAR} AI Commerce. Built on a microservices platform.
      </div>
    </footer>
  )
}
