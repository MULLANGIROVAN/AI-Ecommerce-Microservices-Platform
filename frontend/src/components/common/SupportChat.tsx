import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { X, Send, Bot, User, Loader2 } from 'lucide-react'
import { sendSupportMessage, type SupportTurn } from '@/services/support'
import { getMyProfile } from '@/services/users'
import { useAuth } from '@/context/AuthContext'
import { normalizeError } from '@/services/api'
import { cn } from '@/lib/utils'

// Opened by the navbar "Support" button via a window event — avoids
// prop-drilling through the layout. The panel itself is position:fixed
// bottom-right so it floats above page content.
export const SUPPORT_CHAT_EVENT = 'shopsphere:support-chat'

const QUICK_PROMPTS = [
  'Track my order',
  'Payment options',
  'Return policy',
  'Talk to a human',
]

const welcomeContent = (name: string | null) =>
  name
    ? `Hi ${name}! I'm the ShopSphere support bot — how can I help you today?`
    : "Hi there! I'm the ShopSphere support bot — how can I help you today?"

const WELCOME: SupportTurn = { role: 'assistant', content: welcomeContent(null) }

interface ChatMessage extends SupportTurn {
  pending?: boolean
  error?: boolean
}

export function SupportChat() {
  const { isAuthenticated } = useAuth()
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [displayName, setDisplayName] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const profileFetched = useRef(false)

  useEffect(() => {
    const toggle = () => setOpen((v) => !v)
    window.addEventListener(SUPPORT_CHAT_EVENT, toggle)
    return () => window.removeEventListener(SUPPORT_CHAT_EVENT, toggle)
  }, [])

  // First open: fetch the profile once so the bot can greet by name.
  // Guests and users without a profile get the generic greeting.
  useEffect(() => {
    if (!open || profileFetched.current || !isAuthenticated) return
    profileFetched.current = true
    getMyProfile()
      .then((p) => {
        const first = p?.fullName?.trim().split(/\s+/)[0] || null
        setDisplayName(first)
        setMessages((prev) =>
          prev.length === 1 && prev[0].role === 'assistant'
            ? [{ ...prev[0], content: welcomeContent(first) }]
            : prev,
        )
      })
      .catch(() => {})
  }, [open, isAuthenticated])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, open])

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim()
      if (!trimmed || sending) return

      const history: SupportTurn[] = messages
        .filter((m) => !m.pending && !m.error)
        .map(({ role, content }) => ({ role, content }))
      const userMsg: ChatMessage = { role: 'user', content: trimmed }
      const pendingMsg: ChatMessage = { role: 'assistant', content: '', pending: true }

      setMessages((prev) => [...prev, userMsg, pendingMsg])
      setInput('')
      setSending(true)

      try {
        const res = await sendSupportMessage(trimmed, history, displayName ?? undefined)
        setMessages((prev) =>
          prev.map((m) => (m === pendingMsg ? { ...m, content: res.reply, pending: false } : m)),
        )
      } catch (e) {
        const err = normalizeError(e)
        const content =
          err.status === 401
            ? 'Please sign in to chat with support.'
            : err.status === 503
              ? 'Support chat is not configured yet — please try again later.'
              : 'Sorry, I could not respond right now. Please try again.'
        setMessages((prev) =>
          prev.map((m) => (m === pendingMsg ? { ...m, content, pending: false, error: true } : m)),
        )
      } finally {
        setSending(false)
      }
    },
    [messages, sending, displayName],
  )

  if (!open) return null

  return (
    <div className="fixed bottom-4 right-4 z-50 flex h-[480px] w-[360px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-2xl shadow-ink-900/20 sm:bottom-6 sm:right-6">
      {/* Header */}
      <div className="flex items-center gap-3 bg-ink-950 px-4 py-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-white">
          <Bot className="h-5 w-5" />
        </span>
        <div className="flex-1">
          <p className="text-sm font-bold text-white">ShopSphere Support</p>
          <p className="text-xs text-ink-400">ShopSphere bot · replies instantly</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close support chat"
          className="flex h-8 w-8 items-center justify-center rounded-full text-ink-400 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto bg-ink-50 px-3 py-4">
        {messages.map((m, i) => (
          <div
            key={i}
            className={cn('flex gap-2', m.role === 'user' ? 'justify-end' : 'justify-start')}
          >
            {m.role === 'assistant' && (
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                <Bot className="h-3.5 w-3.5" />
              </span>
            )}
            <div
              className={cn(
                'max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
                m.role === 'user'
                  ? 'rounded-br-md bg-brand-600 text-white'
                  : m.error
                    ? 'rounded-bl-md border border-red-200 bg-red-50 text-red-700'
                    : 'rounded-bl-md bg-white text-ink-800 shadow-sm ring-1 ring-ink-200/60',
              )}
            >
              {m.pending ? (
                <span className="flex items-center gap-1.5 text-ink-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Thinking…
                </span>
              ) : (
                m.content
              )}
            </div>
            {m.role === 'user' && (
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink-200 text-ink-600">
                <User className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Quick prompts — shown only before the first user message */}
      {messages.length === 1 && (
        <div className="flex flex-wrap gap-1.5 border-t border-ink-100 bg-white px-3 py-2.5">
          {QUICK_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => void send(p)}
              className="rounded-full border border-ink-200 bg-ink-50 px-2.5 py-1 text-xs font-medium text-ink-600 transition-colors hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700"
            >
              {p}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void send(input)
        }}
        className="flex items-center gap-2 border-t border-ink-100 bg-white p-2.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type your message…"
          maxLength={2000}
          className="h-10 flex-1 rounded-xl border border-ink-200 bg-ink-50 px-3 text-sm focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending}
          aria-label="Send message"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white transition-all hover:bg-brand-700 active:scale-95 disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
      <p className="bg-white px-3 pb-2 text-center text-[10px] text-ink-400">
        AI assistant can make mistakes ·{' '}
        <Link to="/orders" className="text-brand-600 hover:underline" onClick={() => setOpen(false)}>
          My orders
        </Link>
      </p>
    </div>
  )
}
