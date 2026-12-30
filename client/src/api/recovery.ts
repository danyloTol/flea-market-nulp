import { apiFetch, ensureOk, invalidResponse } from './http.ts'

export async function recover(input: { email: string } | { token: string; newPassword: string }) {
  const reset = 'token' in input
  const response = await apiFetch(reset ? '/auth/reset-password' : '/auth/forgot-password', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  })
  await ensureOk(response)
  if (response.status !== (reset ? 204 : 202)) throw invalidResponse()
}
