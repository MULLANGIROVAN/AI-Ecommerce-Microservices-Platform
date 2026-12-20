import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { TOKEN_KEY } from '@/services/api'
import { loginUser, registerUser, type Credentials } from '@/services/auth'
import { decodeJwt, isTokenExpired } from '@/utils/jwt'

const USER_KEY = 'ecom.auth.user'

export interface AuthUser {
  email: string
  role: string
}

interface PersistedAuth {
  token: string
  user: AuthUser
}

interface AuthState {
  isAuthenticated: boolean
  user: AuthUser | null
  token: string | null
  login: (email: string, password: string) => Promise<AuthUser>
  register: (email: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthState | null>(null)

function readPersisted(): PersistedAuth | null {
  try {
    const token = localStorage.getItem(TOKEN_KEY)
    const raw = localStorage.getItem(USER_KEY)
    if (!token || !raw) return null
    if (isTokenExpired(token)) return null
    const user = JSON.parse(raw) as AuthUser
    // Sanity-check the stored identity still matches the token subject.
    const claims = decodeJwt(token)
    if (!claims?.sub || claims.sub !== user.email) return null
    return { token, user }
  } catch {
    return null
  }
}

function persist(value: PersistedAuth | null) {
  if (value) {
    localStorage.setItem(TOKEN_KEY, value.token)
    localStorage.setItem(USER_KEY, JSON.stringify(value.user))
  } else {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<PersistedAuth | null>(() => readPersisted())

  // Auth state is restored lazily from localStorage above; tokens that expire
  // while the tab stays open are handled by the axios 401 interceptor.

  const login = useCallback(async (email: string, password: string) => {
    const token = await loginUser({ email, password } satisfies Credentials)
    const claims = decodeJwt(token)
    if (!claims?.sub || !claims?.exp || isTokenExpired(token)) {
      throw new Error('Received an invalid token from the server')
    }
    const next = { token, user: { email: claims.sub, role: claims.role ?? 'USER' } }
    persist(next)
    setAuth(next)
    return next.user
  }, [])

  const register = useCallback(async (email: string, password: string) => {
    await registerUser({ email, password } satisfies Credentials)
  }, [])

  const logout = useCallback(() => {
    persist(null)
    setAuth(null)
  }, [])

  const value = useMemo<AuthState>(
    () => ({
      isAuthenticated: auth != null,
      user: auth?.user ?? null,
      token: auth?.token ?? null,
      login,
      register,
      logout,
    }),
    [auth, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
