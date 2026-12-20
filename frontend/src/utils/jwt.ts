// Client-side JWT payload decode — for UI display and session restore ONLY.
// The backend re-validates every request; decoded claims are never treated
// as proof of authorization.

export interface JwtClaims {
  sub?: string
  role?: string
  exp?: number
  iat?: number
}

export function decodeJwt(token: string): JwtClaims | null {
  try {
    const payload = token.split('.')[1]
    if (!payload) return null
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
    const json = atob(padded)
    return JSON.parse(json) as JwtClaims
  } catch {
    return null
  }
}

export function isTokenExpired(token: string): boolean {
  const claims = decodeJwt(token)
  if (!claims?.exp) return true // no expiry claim -> treat as invalid
  return claims.exp * 1000 <= Date.now()
}
