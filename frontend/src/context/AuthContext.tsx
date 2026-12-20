import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { TOKEN_KEY } from '@/services/api'

interface AuthState {
  isAuthenticated: boolean
  token: string | null
  // Placeholder until the auth endpoints are wired — see Phase 2.
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY))

  const persist = useCallback((value: string | null) => {
    setToken(value)
    if (value) {
      localStorage.setItem(TOKEN_KEY, value)
    } else {
      localStorage.removeItem(TOKEN_KEY)
    }
  }, [])

  // Phase 1 stubs — replaced by real /api/auth calls in Phase 2.
  const login = useCallback(async (_email: string, _password: string) => {
    throw new Error('Authentication is not connected yet (Phase 2)')
  }, [])

  const register = useCallback(async (_email: string, _password: string) => {
    throw new Error('Registration is not connected yet (Phase 2)')
  }, [])

  const logout = useCallback(() => persist(null), [persist])

  const value = useMemo<AuthState>(
    () => ({ isAuthenticated: token != null, token, login, register, logout }),
    [token, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
