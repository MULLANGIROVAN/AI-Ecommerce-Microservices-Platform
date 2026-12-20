import api from './api'

// Auth Service contract (verified against auth-service source):
//   POST /api/auth/register {email,password} -> 200 "User registered successfully"
//   POST /api/auth/login    {email,password} -> 200 raw JWT string (text body)
// Errors: 400 {status,error,details:{field:msg}}, 401/409/429 {status,error,message}

export interface Credentials {
  email: string
  password: string
}

export async function registerUser(credentials: Credentials): Promise<void> {
  await api.post('/api/auth/register', credentials)
}

export async function loginUser(credentials: Credentials): Promise<string> {
  // The endpoint returns the JWT as a plain-text body, not JSON.
  const res = await api.post('/api/auth/login', credentials, { responseType: 'text' })
  const token = typeof res.data === 'string' ? res.data : String(res.data)
  return token.trim().replace(/^"|"$/g, '')
}
