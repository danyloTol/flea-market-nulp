import { ask } from '../components/ui/feedback'
import { ReportQueue } from '../components/Reports'
import { ApiError } from '../api/http'
import { useEffect, useState } from 'react'
import { AlertTriangle, Ban, CheckCircle2, LoaderCircle, ShieldAlert, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  deleteModerationUser,
  getModerationUsers,
  setUserBan,
  type ModerationUser,
} from '../api/moderation'

export default function ModerationPage() {
  const { token, user, isAuthenticated } = useAuth()
  if (!token || user?.role !== 'MODERATOR') {
    return (
      <div className="mx-auto flex min-h-[55vh] max-w-2xl items-center justify-center px-4 py-12">
        <div className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center shadow-sm">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-300">
            <ShieldAlert className="size-7" />
          </span>
          <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-slate-100">Доступ обмежено</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Ця сторінка доступна лише авторизованим користувачам із роллю MODERATOR.
          </p>
          <Link
            to={isAuthenticated ? '/' : '/login'}
            className="mt-6 inline-flex min-h-10 items-center justify-center rounded-xl bg-[#244393] px-5 text-sm font-semibold text-white hover:bg-[#1c3474]"
          >
            {isAuthenticated ? 'На головну' : 'Увійти'}
          </Link>
        </div>
      </div>
    )
  }

  return <ModerationPanel key={token} token={token} />
}

function ModerationPanel({ token }: { token: string }) {
  const [revision, setRevision] = useState(0)
  const [users, setUsers] = useState<ModerationUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<ModerationUser | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    getModerationUsers(token, signal).then(
      list => {
        if (signal.aborted) return
        setUsers(list)
        setLoading(false)
      },
      err => {
        if (signal.aborted) return
        setError(err instanceof ApiError ? err.message : 'Не вдалося завантажити користувачів')
        setLoading(false)
      },
    )
    return () => controller.abort()
  }, [token, revision])

  function reload() {
    setLoading(true)
    setError(null)
    setRevision(value => value + 1)
  }

  async function handleToggleBan(target: ModerationUser) {
    const nextBanned = !target.bannedAt
    const reason = nextBanned ? await ask('Заблокувати користувача?', 'Заблокувати', true) : undefined
    if (nextBanned && !reason) return
    setBusyId(target.id)
    setError(null)
    try {
      const updated = await setUserBan(token, target.id, nextBanned, reason)
      setRevision(value => value + 1)
      setUsers((prev) =>
        prev.map((item) => (item.id === target.id ? { ...item, bannedAt: updated.bannedAt } : item)),
      )
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не вдалося змінити статус бану')
    } finally {
      setBusyId(null)
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDeleteUser) return
    const targetId = confirmDeleteUser.id
    setBusyId(targetId)
    setError(null)
    try {
      await deleteModerationUser(token, targetId)
      setRevision(value => value + 1)
      setUsers((prev) => prev.filter((item) => item.id !== targetId))
      setConfirmDeleteUser(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не вдалося видалити користувача')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Панель модерації</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Керування акаунтами студентів, блокування порушників та видалення спам-профілів.
          </p>
        </div>
        <button
          type="button"
          onClick={reload}
          disabled={loading || busyId !== null}
          className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
        >
          Оновити список
        </button>
      </div>

      <ReportQueue token={token} revision={revision} />
      <h2 className="mb-4 text-xl font-bold dark:text-white">Користувачі</h2>
      {error && (
        <div className="mb-5 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/60 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500 dark:text-slate-400">
            <LoaderCircle className="size-5 animate-spin text-[#244393] dark:text-blue-300" />
            Завантаження користувачів...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700 text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3.5">Користувач</th>
                  <th className="px-5 py-3.5">Email</th>
                  <th className="px-5 py-3.5">Роль</th>
                  <th className="px-5 py-3.5">Оголошень</th>
                  <th className="px-5 py-3.5">Статус</th>
                  <th className="px-5 py-3.5 text-right">Дії</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((item) => {
                  const isModerator = item.role === 'MODERATOR'
                  const isBanned = Boolean(item.bannedAt)
                  const isBusy = busyId === item.id

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/70">
                      <td className="px-5 py-4 font-medium text-slate-900 dark:text-slate-100">{item.name}
                        {item.banReason && <p className="max-w-xs whitespace-normal break-words text-xs text-red-600 dark:text-red-300">{item.banReason}</p>}
                      </td>
                      <td className="px-5 py-4 text-slate-600 dark:text-slate-300">{item.email}</td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            isModerator
                              ? 'bg-blue-50 dark:bg-blue-950 text-[#244393] dark:text-blue-300 ring-1 ring-blue-200 dark:ring-blue-800'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {item.role}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-slate-600 dark:text-slate-300">{item._count.products}</td>
                      <td className="px-5 py-4">
                        {isBanned ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 dark:bg-red-950/60 px-2.5 py-0.5 text-xs font-semibold text-red-700 dark:text-red-300 ring-1 ring-red-200 dark:ring-red-800">
                            Заблокований
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-200 dark:ring-emerald-800">
                            Активний
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        {isModerator ? (
                          <span className="block text-right text-xs text-slate-400">Захищено</span>
                        ) : (
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleBan(item)}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                                isBanned
                                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900'
                                  : 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900'
                              }`}
                            >
                              {isBanned ? (
                                <>
                                  <CheckCircle2 className="size-3.5" />
                                  Розбанити
                                </>
                              ) : (
                                <>
                                  <Ban className="size-3.5" />
                                  Забанити
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteUser(item)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 transition-colors hover:bg-red-50 dark:hover:bg-red-950 disabled:opacity-50"
                            >
                              <Trash2 className="size-3.5" />
                              Видалити
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {confirmDeleteUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/70 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-300">
                <AlertTriangle className="size-5" />
              </span>
              <div>
                <h2 id="delete-modal-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Видалити користувача?
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  Ви збираєтесь видалити акаунт{' '}
                  <strong className="text-slate-900 dark:text-slate-100">{confirmDeleteUser.name}</strong> (
                  <span className="font-medium text-slate-800 dark:text-slate-200">{confirmDeleteUser.email}</span>).
                </p>
                <p className="mt-2 rounded-lg bg-red-50 dark:bg-red-950/60 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300">
                  Увага: разом із цим акаунтом із бази даних назавжди буде видалено всі його оголошення (
                  {confirmDeleteUser._count.products} шт.)!
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                disabled={busyId === confirmDeleteUser.id}
                onClick={() => setConfirmDeleteUser(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Скасувати
              </button>
              <button
                type="button"
                disabled={busyId === confirmDeleteUser.id}
                onClick={() => void handleConfirmDelete()}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {busyId === confirmDeleteUser.id ? 'Видалення...' : 'Так, видалити'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
