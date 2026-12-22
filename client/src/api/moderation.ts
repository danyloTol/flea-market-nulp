import { readJson, invalidResponse, ensureOk } from './http.ts'
import { authFetch } from './session.ts'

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

export async function getModerationUsers(token: string, signal?: AbortSignal): Promise<ModerationUser[]> {
  const response = await authFetch('/moderation/users', token, { signal })
  const data = await readJson<{ users: ModerationUser[] }>(response)
  if (!Array.isArray(data.users)) throw invalidResponse()
  return data.users
}

export async function setUserBan(
  token: string,
  userId: string,
  banned: boolean,
): Promise<ModerationUser> {
  const response = await authFetch(`/moderation/users/${encodeURIComponent(userId)}/ban`, token, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ banned }),
  })
  const data = await readJson<{ user: ModerationUser }>(response)
  if (data.user?.id !== userId) throw invalidResponse()
  return data.user
}

export async function deleteModerationUser(token: string, userId: string): Promise<void> {
  const response = await authFetch(`/moderation/users/${encodeURIComponent(userId)}`, token, {
    method: 'DELETE',
  })
  await ensureOk(response)
}