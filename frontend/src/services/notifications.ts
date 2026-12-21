import api from './api'
import type {
  AppNotification, NotificationChannel, NotificationPage,
  NotificationStatus, NotificationType,
} from '@/types'

// Notification Service contract (verified against routers/notifications.py):
//   GET  /api/notifications/my-notifications?page&size -> NotificationPage
//        (JWT required; gateway also requires auth for this path)
//   GET  /api/notifications/{id}          -> NotificationOut (owner/ADMIN)
//   POST /api/notifications/{id}/retry    -> NotificationOut (owner/ADMIN;
//        re-attempts PENDING/FAILED delivery — NOT a read receipt)
//   POST /api/notifications/send          -> INTERNAL ONLY (X-Internal-Token),
//        never called from the frontend
// There is NO mark-as-read, NO unread count, and NO delete endpoint —
// `status` is email delivery status, not read state.

interface WireNotification {
  id: string
  user_email: string
  order_id: string | null
  payment_id: string | null
  notification_type: NotificationType
  channel: NotificationChannel
  subject: string
  message: string
  status: NotificationStatus
  retry_count: number
  error_message: string | null
  created_at: string
  updated_at: string
  sent_at: string | null
}

interface WirePage {
  content: WireNotification[]
  page: number
  size: number
  total_elements: number
  total_pages: number
}

function toNotification(w: WireNotification): AppNotification {
  return {
    id: w.id,
    userEmail: w.user_email,
    orderId: w.order_id,
    paymentId: w.payment_id,
    type: w.notification_type,
    channel: w.channel,
    subject: w.subject,
    message: w.message,
    status: w.status,
    retryCount: w.retry_count,
    errorMessage: w.error_message,
    createdAt: w.created_at,
    updatedAt: w.updated_at,
    sentAt: w.sent_at,
  }
}

export async function getMyNotifications(page = 0, size = 20): Promise<NotificationPage> {
  const res = await api.get<WirePage>('/api/notifications/my-notifications', {
    params: { page, size },
  })
  const w = res.data
  return {
    content: w.content.map(toNotification),
    page: w.page,
    size: w.size,
    totalElements: w.total_elements,
    totalPages: w.total_pages,
  }
}

export async function retryNotification(id: string): Promise<AppNotification> {
  const res = await api.post<WireNotification>(`/api/notifications/${id}/retry`)
  return toNotification(res.data)
}
