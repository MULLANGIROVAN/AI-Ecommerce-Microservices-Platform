import { useCallback, useEffect, useState } from 'react'
import { getMyProfile } from '@/services/users'
import { normalizeError } from '@/services/api'
import type { UserProfile } from '@/types'

// Loads the caller's own profile. `profile === null` after loading means
// "no profile exists yet" (404) — distinct from a load failure.
export function useProfile() {
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(() => {
    setLoading(true)
    setError(null)
    getMyProfile()
      .then(setProfile)
      .catch((e) => setError(normalizeError(e).message))
      .finally(() => setLoading(false))
  }, [])

  useEffect(reload, [reload])

  return { profile, setProfile, loading, error, reload }
}
