import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { User, Mail, Phone, MapPin, LogOut, ShoppingCart, Receipt, Trash2, CheckCircle2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useProfile } from '@/hooks/useProfile'
import { createProfile, updateProfile, deleteProfile } from '@/services/users'
import { normalizeError } from '@/services/api'
import { Loading } from '@/components/common/Loading'
import { ErrorState } from '@/components/common/ErrorState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatDate } from '@/utils/format'
import type { ProfileRequest } from '@/types'

// Client-side validation only — the service stores these fields verbatim
// (fullName is the sole required field server-side).
const schema = z.object({
  fullName: z.string().min(1, 'Full name is required').max(120),
  phone: z.string().regex(/^[0-9]{10}$/, 'Enter a valid 10-digit phone').or(z.literal('')),
  address: z.string().max(300).optional(),
  city: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  country: z.string().max(100).optional(),
  postalCode: z.string().max(20).optional(),
  imageUrl: z.string().url('Enter a valid URL').or(z.literal('')).optional(),
})
type FormData = z.infer<typeof schema>

const EMPTY_FORM: FormData = {
  fullName: '', phone: '', address: '', city: '', state: '',
  country: '', postalCode: '', imageUrl: '',
}

export function ProfilePage() {
  const { isAuthenticated, user, logout } = useAuth()
  const { profile, setProfile, loading, error, reload } = useProfile()
  const [notice, setNotice] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } =
    useForm<FormData>({ resolver: zodResolver(schema) })

  // Prepopulate once the profile loads (or stays empty for new profiles).
  useEffect(() => {
    if (loading) return
    reset(profile ? {
      fullName: profile.fullName ?? '',
      phone: profile.phone ?? '',
      address: profile.address ?? '',
      city: profile.city ?? '',
      state: profile.state ?? '',
      country: profile.country ?? '',
      postalCode: profile.postalCode ?? '',
      imageUrl: profile.imageUrl ?? '',
    } : EMPTY_FORM)
  }, [profile, loading, reset])

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-24 text-center">
        <User className="mx-auto h-16 w-16 text-ink-300" />
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Sign in to view your profile</h1>
      </div>
    )
  }

  const onSubmit = async (form: FormData) => {
    setFormError(null)
    setNotice(null)
    const body: ProfileRequest = {
      fullName: form.fullName.trim(),
      phone: form.phone || undefined,
      address: form.address?.trim() || undefined,
      city: form.city?.trim() || undefined,
      state: form.state?.trim() || undefined,
      country: form.country?.trim() || undefined,
      postalCode: form.postalCode?.trim() || undefined,
      imageUrl: form.imageUrl?.trim() || undefined,
    }
    try {
      const saved = profile ? await updateProfile(body) : await createProfile(body)
      setProfile(saved)
      setNotice(profile ? 'Profile updated.' : 'Profile created.')
    } catch (e) {
      setFormError(normalizeError(e).message)
    }
  }

  const doDelete = async () => {
    setDeleting(true)
    setFormError(null)
    try {
      await deleteProfile()
      setProfile(null)
      reset(EMPTY_FORM)
      setConfirmDelete(false)
      setNotice('Profile deleted. Your account and order history are unaffected.')
    } catch (e) {
      setFormError(normalizeError(e).message)
      setConfirmDelete(false)
    } finally {
      setDeleting(false)
    }
  }

  if (loading) return <Loading label="Loading profile…" fullPage />
  if (error) return <div className="mx-auto max-w-3xl px-4 py-10"><ErrorState message={error} onRetry={reload} /></div>

  const hasProfile = profile != null

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-ink-900">My account</h1>
        <p className="mt-1 text-sm text-ink-500">Profile details and account shortcuts</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        {/* Account card */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-ink-200 bg-white p-6 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-50 text-2xl font-bold text-brand-700">
              {(profile?.fullName || user?.email || '?').charAt(0).toUpperCase()}
            </div>
            <p className="mt-3 font-semibold text-ink-900">{profile?.fullName || user?.email}</p>
            <p className="text-sm text-ink-500">{user?.email}</p>
            <span className="mt-2 inline-block rounded-full bg-ink-100 px-3 py-0.5 text-xs font-semibold uppercase tracking-wide text-ink-600">
              {user?.role ?? 'USER'}
            </span>
            {profile?.createdAt && (
              <p className="mt-3 text-xs text-ink-400">Member since {formatDate(profile.createdAt)}</p>
            )}
          </div>

          <div className="rounded-2xl border border-ink-200 bg-white p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-400">Shortcuts</p>
            <div className="space-y-1">
              <Link to="/orders" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-ink-700 hover:bg-ink-50">
                <Receipt className="h-4 w-4" /> My orders
              </Link>
              <Link to="/cart" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-ink-700 hover:bg-ink-50">
                <ShoppingCart className="h-4 w-4" /> Cart
              </Link>
              <button
                type="button"
                onClick={logout}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
              >
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            </div>
          </div>
        </div>

        {/* Profile form */}
        <div className="space-y-4">
          {!hasProfile && (
            <div className="rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">
              You don't have a profile yet — fill in the form to create one.
            </div>
          )}
          {notice && (
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              <CheckCircle2 className="h-4 w-4" /> {notice}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="rounded-2xl border border-ink-200 bg-white p-6">
            <h2 className="font-bold text-ink-900">{hasProfile ? 'Profile details' : 'Create profile'}</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink-700"><User className="h-3.5 w-3.5" /> Full name *</label>
                <Input placeholder="Rohan Kumar" {...register('fullName')} />
                {errors.fullName && <p className="mt-1 text-xs text-red-600">{errors.fullName.message}</p>}
              </div>
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink-700"><Phone className="h-3.5 w-3.5" /> Phone</label>
                <Input placeholder="9876543210" inputMode="numeric" {...register('phone')} />
                {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone.message}</p>}
              </div>
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink-700"><Mail className="h-3.5 w-3.5" /> Email</label>
                <Input value={user?.email ?? ''} disabled className="bg-ink-50" />
                <p className="mt-1 text-xs text-ink-400">Email is your sign-in identity and can't be changed here.</p>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink-700"><MapPin className="h-3.5 w-3.5" /> Address</label>
                <Input placeholder="House no, street" {...register('address')} />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-700">City</label>
                <Input {...register('city')} />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-700">State</label>
                <Input {...register('state')} />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-700">Postal code</label>
                <Input {...register('postalCode')} />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-700">Country</label>
                <Input {...register('country')} />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-sm font-medium text-ink-700">Photo URL</label>
                <Input type="url" placeholder="https://…" {...register('imageUrl')} />
                {errors.imageUrl && <p className="mt-1 text-xs text-red-600">{errors.imageUrl.message}</p>}
              </div>
            </div>

            {formError && <p className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}

            <div className="mt-6 flex items-center justify-between">
              {hasProfile ? (
                <Button type="button" variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => setConfirmDelete(true)}>
                  <Trash2 className="h-4 w-4" /> Delete profile
                </Button>
              ) : <span />}
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Saving…' : hasProfile ? 'Save changes' : 'Create profile'}
              </Button>
            </div>
          </form>

          {hasProfile && (
            <p className="text-xs text-ink-400">
              Profile ID {profile.id} · Last updated {profile.updatedAt ? formatDate(profile.updatedAt) : '—'}
            </p>
          )}
        </div>
      </div>

      {/* Delete confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/50 p-4" onClick={() => !deleting && setConfirmDelete(false)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold text-ink-900">Delete profile?</h2>
            <p className="mt-2 text-sm text-ink-600">
              Your name, phone, address and photo will be removed. Your sign-in account,
              orders and payments are <strong>not</strong> deleted.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirmDelete(false)} disabled={deleting}>Cancel</Button>
              <Button variant="destructive" onClick={doDelete} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete profile'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
