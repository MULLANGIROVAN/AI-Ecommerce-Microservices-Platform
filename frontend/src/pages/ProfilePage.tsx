import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { User, Mail, Phone, MapPin } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SectionHeading } from '@/components/common/SectionHeading'

const schema = z.object({
  firstName: z.string().min(1, 'Required'),
  lastName: z.string().min(1, 'Required'),
  phone: z.string().regex(/^[0-9]{10}$/, 'Enter a valid 10-digit phone'),
  address: z.string().min(10, 'Enter a complete address'),
})
type FormData = z.infer<typeof schema>

export function ProfilePage() {
  const { isAuthenticated } = useAuth()
  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({ resolver: zodResolver(schema) })

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-24 text-center">
        <User className="mx-auto h-16 w-16 text-ink-300" />
        <h1 className="mt-4 text-2xl font-bold text-ink-900">Sign in to view your profile</h1>
      </div>
    )
  }

  const onSubmit = () => {
    // Phase 2 — PUT /api/users/me/profile
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <SectionHeading title="My profile" subtitle="Manage your account details" />
      <form onSubmit={handleSubmit(onSubmit)} className="rounded-xl border border-ink-200 bg-white p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink-700"><User className="h-3.5 w-3.5" /> First name</label>
            <Input placeholder="Rohan" {...register('firstName')} />
            {errors.firstName && <p className="mt-1 text-xs text-red-600">{errors.firstName.message}</p>}
          </div>
          <div>
            <label className="mb-1.5 text-sm font-medium text-ink-700">Last name</label>
            <Input placeholder="Kumar" {...register('lastName')} />
            {errors.lastName && <p className="mt-1 text-xs text-red-600">{errors.lastName.message}</p>}
          </div>
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink-700"><Mail className="h-3.5 w-3.5" /> Email</label>
            <Input type="email" disabled placeholder="you@example.com" className="bg-ink-50" />
            <p className="mt-1 text-xs text-ink-400">Email can't be changed</p>
          </div>
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink-700"><Phone className="h-3.5 w-3.5" /> Phone</label>
            <Input placeholder="9876543210" maxLength={10} {...register('phone')} />
            {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone.message}</p>}
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink-700"><MapPin className="h-3.5 w-3.5" /> Address</label>
            <Input placeholder="House no, street, city, pincode" {...register('address')} />
            {errors.address && <p className="mt-1 text-xs text-red-600">{errors.address.message}</p>}
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <Button type="submit">Save changes</Button>
        </div>
      </form>
      <p className="mt-4 text-center text-xs text-ink-400">Profile persistence connects in Phase 2 via user-service.</p>
    </div>
  )
}
