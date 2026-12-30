import { readJson, invalidResponse, ensureOk } from './http.ts'
import { authFetch } from './session.ts'

export interface ModerationUser {
  id: string
  name: string
  email: string
  role: 'USER' | 'MODERATOR'
  bannedAt: string | null
  banReason?: string | null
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
  reason?: string,
): Promise<ModerationUser> {
  const response = await authFetch(`/moderation/users/${encodeURIComponent(userId)}/ban`, token, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ banned, reason }),
  })
  const data = await readJson<{ user: ModerationUser }>(response)
  if (data.user?.id !== userId) throw invalidResponse()
  return data.user
}

export const reasons = {
  SPAM: 'Спам або повторне оголошення', FRAUD: 'Підозра на шахрайство',
  PROHIBITED: 'Заборонений товар', MISLEADING: 'Неправдивий опис', OTHER: 'Інше',
}
export type Decision = 'HIDE' | 'DISMISS' | 'RESTORE'
export type View = 'pending' | 'hidden' | 'history'
type Report = {
  id: string; createdAt: string; reason: keyof typeof reasons; details: string | null
  product: { id: string; title: string; description: string; images: string[]; hiddenReason: string | null }
}
type AuditEvent = {
  id: string; createdAt: string; action: Decision | 'BAN' | 'UNBAN' | 'DELETE_USER'
  targetId: string; moderatorId: string; reason: string | null
}
export type ReportPage = { data: (Report | AuditEvent)[]; hasMore: boolean }

export async function getReports(token: string, view: View, page: number, signal: AbortSignal) {
  const result = await readJson<ReportPage>(await authFetch('/moderation/reports?view=' + view + '&page=' + page, token, { signal }))
  if (!Array.isArray(result.data)) throw invalidResponse()
  return result
}

export async function submitReport(token: string, productId: string, reason: string, details: string) {
  await ensureOk(await authFetch('/moderation/reports', token, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ productId, reason, details }),
  }))
}

export async function decide(token: string, id: string, action: Decision, reason: string) {
  await ensureOk(await authFetch('/moderation/reports/' + encodeURIComponent(id), token, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, reason }),
  }))
}

export async function deleteModerationUser(token: string, userId: string): Promise<void> {
  const response = await authFetch(`/moderation/users/${encodeURIComponent(userId)}`, token, {
    method: 'DELETE',
  })
  await ensureOk(response)
}
