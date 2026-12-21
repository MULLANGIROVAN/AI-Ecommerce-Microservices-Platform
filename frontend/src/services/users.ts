import api from './api'
import type { ProfileRequest, UserProfile } from '@/types'

// User Service contract (verified against user.routes.js / user.service.js):
//   POST   /api/users/profile  -> 201 UserProfile (fullName required;
//          409 if an active profile already exists)
//   GET    /api/users/me       -> 200 UserProfile | 404 (no profile yet)
//   PUT    /api/users/me       -> 200 UserProfile (404 if none; partial update
//          of whitelisted fields only — email is never client-settable)
//   DELETE /api/users/me       -> 204 (soft delete: isActive=false; the auth
//          account itself is NOT deleted)
//   GET    /api/users/{id}     -> public fields for others, private fields
//          for owner/ADMIN
// All routes require a valid JWT (authMiddleware).

export async function getMyProfile(): Promise<UserProfile | null> {
  try {
    const res = await api.get<UserProfile>('/api/users/me')
    return res.data
  } catch (e) {
    const status = (e as { response?: { status?: number } }).response?.status
    if (status === 404) return null
    throw e
  }
}

export async function createProfile(data: ProfileRequest): Promise<UserProfile> {
  const res = await api.post<UserProfile>('/api/users/profile', data)
  return res.data
}

export async function updateProfile(data: ProfileRequest): Promise<UserProfile> {
  const res = await api.put<UserProfile>('/api/users/me', data)
  return res.data
}

export async function deleteProfile(): Promise<void> {
  await api.delete('/api/users/me')
}
