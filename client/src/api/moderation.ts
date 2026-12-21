import { authFetch } from './session.ts'
import { apiBaseUrl } from './products'

export interface ModerationUser {
  id: string
  name: string
  email: string
  role: 'USER' | 'MODERATOR'
  bannedAt: string | null
  createdAt: string
  _count: {
    products: number
  }
}

export class ModerationApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ModerationApiError'
    this.status = status
  }
}

async function parseJson<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => ({}))) as T & { message?: string }
  if (!response.ok) {
    throw new ModerationApiError(
      data.message || 'Помилка запиту до API модерації',
      response.status,
    )
  }
  return data
}

export async function getModerationUsers(token: string): Promise<ModerationUser[]> {
  const response = await authFetch(`${apiBaseUrl}/moderation/users`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = await parseJson<{ users: ModerationUser[] }>(response)
  return data.users
}

export async function setUserBan(
  token: string,
  userId: string,
  banned: boolean,
): Promise<ModerationUser> {
  const response = await authFetch(`${apiBaseUrl}/moderation/users/${encodeURIComponent(userId)}/ban`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ banned }),
  })
  const data = await parseJson<{ user: ModerationUser }>(response)
  return data.user
}

export async function deleteModerationUser(token: string, userId: string): Promise<void> {
  const response = await authFetch(`${apiBaseUrl}/moderation/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  await parseJson<{ message: string }>(response)
}