import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import type { ApiErrorBody } from '@/types'
import { isTokenExpired } from '@/utils/jwt'

// Single entry point: the API Gateway. All backend calls go through here —
// never hardcode service URLs in components.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

// Attach the stored JWT to every request. Token storage is owned by
// AuthContext — we read localStorage directly to avoid a circular import.
const TOKEN_KEY = 'ecom.auth.token'

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem(TOKEN_KEY)
  // Never attach an expired token: downstream services reject it with 401
  // even on public routes, which would bounce guests to /login spuriously.
  if (token && !isTokenExpired(token)) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Any 401 from a protected endpoint means the token is expired/invalid —
// clear local auth state and send the user back to login. Auth endpoints
// themselves are excluded so a failed login doesn't wipe state/loop.
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const url = error.config?.url ?? ''
    const isAuthEndpoint = url.startsWith('/api/auth/')
    if (error.response?.status === 401 && !isAuthEndpoint) {
      localStorage.removeItem(TOKEN_KEY)
      localStorage.removeItem('ecom.auth.user')
      if (!window.location.pathname.startsWith('/login')) {
        window.location.assign('/login')
      }
    }
    return Promise.reject(error)
  },
)

export interface NormalizedApiError {
  status: number
  message: string
  data?: ApiErrorBody
}

// Normalize every backend error shape ({status,error,message} from the
// Java services, {detail} from FastAPI, axios network errors) into one
// type the UI can render uniformly.
export function normalizeError(error: unknown): NormalizedApiError {
  if (axios.isAxiosError(error)) {
    const err = error as AxiosError<ApiErrorBody & { detail?: string | { msg: string }[] }>
    const status = err.response?.status ?? 0
    const body = err.response?.data
    let message = err.message
    if (typeof body?.message === 'string' && body.message) {
      message = body.message
    } else if (typeof body?.detail === 'string') {
      message = body.detail
    } else if (Array.isArray(body?.detail)) {
      message = body.detail.map((d) => d.msg).join(', ')
    } else if (body?.error) {
      message = body.error
    }
    if (status === 0) {
      message = 'Cannot reach the server. Is the backend running?'
    }
    return { status, message, data: body }
  }
  return { status: 0, message: error instanceof Error ? error.message : 'Unexpected error' }
}

// Convenience: unwrap the axios response data.
export async function apiGet<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const res = await api.get<T>(url, { params })
  return res.data
}

export async function apiPost<T>(url: string, body?: unknown): Promise<T> {
  const res = await api.post<T>(url, body)
  return res.data
}

export { api, TOKEN_KEY }
export default api
