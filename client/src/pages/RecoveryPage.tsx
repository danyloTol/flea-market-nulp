import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { KeyRound, Mail, CheckCircle2 } from 'lucide-react'
import { recover } from '../api/recovery'
import { forgetSession } from '../api/session'
import { newPasswordError } from '../utils/password'

const field = 'mt-2 block w-full rounded-xl border border-slate-300 bg-white p-3 text-base focus:outline-blue-500 dark:border-slate-600 dark:bg-slate-800'
const link = 'text-sm font-medium text-blue-600 hover:underline dark:text-blue-400'

export default function RecoveryPage({ reset = false }: { reset?: boolean }) {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const missing = reset && !/^[a-f0-9]{64}$/.test(token)
  const Icon = done ? CheckCircle2 : reset ? KeyRound : Mail

  useEffect(() => {
    if (reset) window.history.replaceState(window.history.state, '', window.location.pathname)
  }, [reset])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    const newPassword = String(fields.get('password') ?? '')
    if (reset) {
      const issue = newPasswordError(newPassword)
      if (issue) return setError(issue)
      if (newPassword !== fields.get('confirm')) return setError('Паролі не збігаються.')
    }
    setError('')
    setBusy(true)
    try {
      await recover(reset ? { token, newPassword } : { email: String(fields.get('email')).trim() })
      if (reset) forgetSession()
      setDone(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не вдалося виконати запит.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="mx-auto max-w-md px-4 py-16">
    <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <Icon className="h-9 w-9 text-blue-500" aria-hidden />
      <h1 className="text-2xl font-bold">{done ? reset ? 'Пароль змінено' : 'Перевірте пошту'
        : reset ? 'Новий пароль' : 'Відновлення пароля'}</h1>
      {done ? <p role="status">{reset ? 'Усі сеанси завершено. Увійдіть із новим паролем.'
        : 'Якщо для цієї адреси є активний акаунт, ви отримаєте лист. Посилання діє 15 хвилин. Перевірте також папку «Спам».'}</p>
        : missing ? <p role="alert">Відкрийте повне посилання з листа або запросіть нове.</p>
        : <form className="space-y-4" onSubmit={submit}>
          {reset ? <>
            <label className="block text-sm">Новий пароль (від 8 символів)
              <input required type="password" name="password" autoComplete="new-password" className={field} />
            </label>
            <label className="block text-sm">Повторіть пароль
              <input required type="password" name="confirm" autoComplete="new-password" className={field} />
            </label>
          </> : <label className="block text-sm">Електронна пошта вашого акаунта
            <input required type="email" maxLength={254} name="email" autoComplete="email" className={field} />
          </label>}
          {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-blue-600 p-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
            {busy ? 'Зачекайте…' : reset ? 'Змінити пароль' : 'Надіслати посилання'}
          </button>
        </form>}
      {reset && !done && <Link className={link + ' block'} to="/forgot-password">Запросити нове посилання</Link>}
      <Link className={link + ' block'} to="/login">Повернутися до входу</Link>
    </div>
  </section>
}
