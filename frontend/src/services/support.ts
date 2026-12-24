import api from './api'

// Customer support chat — proxied to Gemini by ai-recommendation-service
// at POST /api/support/chat. Requires a JWT (guests get 401 and should be
// prompted to sign in). The Gemini key never reaches the browser.

export interface SupportTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface SupportChatResponse {
  reply: string
}

export async function sendSupportMessage(
  message: string,
  history: SupportTurn[] = [],
  userName?: string,
): Promise<SupportChatResponse> {
  const res = await api.post<SupportChatResponse>('/api/support/chat', {
    message,
    history,
    userName: userName || undefined,
  })
  return res.data
}
