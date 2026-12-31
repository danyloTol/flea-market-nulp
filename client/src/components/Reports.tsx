import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Flag } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { decide, getReports, reasons, submitReport, type Decision, type ReportPage, type View } from '../api/moderation'

const button = 'min-h-10 cursor-pointer rounded-xl border border-slate-300 px-4 text-sm font-medium hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:hover:bg-slate-800'
const field = 'block w-full rounded-xl border border-slate-300 bg-white p-3 dark:border-slate-600 dark:bg-slate-900'
const tabs = { pending: 'Скарги', hidden: 'Приховані', history: 'Історія дій' }
const actions = {
  HIDE: 'Оголошення приховано', DISMISS: 'Скаргу відхилено', RESTORE: 'Оголошення відновлено',
  BAN: 'Акаунт заблоковано', UNBAN: 'Акаунт розблоковано', DELETE_USER: 'Акаунт видалено',
}
const message = (err: unknown) => err instanceof Error ? err.message : 'Спробуйте ще раз'

export function ReportButton({ product }: { product: { id: string; userId?: string } }) {
  const { token, user } = useAuth()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  if (user?.id && user.id === product.userId) return null
  if (sent) return <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">Скаргу передано на розгляд</p>
  return <div className="text-sm text-slate-700 dark:text-slate-200">
    <button className="flex min-h-10 cursor-pointer items-center gap-2 hover:underline" disabled={busy}
      aria-expanded={open} onClick={() => setOpen(!open)}><Flag size={16} />Поскаржитися</button>
    {open && (!token ? <Link className="underline" to={'/login?next=' + encodeURIComponent('/product/' + product.id)}>Увійдіть, щоб подати скаргу</Link> :
      <form className="space-y-3" onSubmit={async e => {
        e.preventDefault()
        const details = String(new FormData(e.currentTarget).get('details'))
        setBusy(true)
        setError('')
        try {
          await submitReport(token, product.id, reason, details)
          setSent(true)
        } catch (err) { setError(message(err)) } finally { setBusy(false) }
      }}>
        <select className={field} required value={reason} disabled={busy} aria-label="Причина скарги" onChange={e => setReason(e.target.value)}>
          <option value="">Оберіть причину</option>
          {Object.entries(reasons).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <textarea className={field} name="details" disabled={busy} maxLength={500} required={reason === 'OTHER'}
          aria-label="Опис скарги" placeholder="Що саме варто перевірити?" />
        {error && <p role="alert">{error}</p>}
        <button className={button} disabled={busy}>Надіслати скаргу</button>
      </form>)}
  </div>
}

export function ReportQueue({ token, revision }: { token: string; revision: number }) {
  const [view, setView] = useState<View>('pending')
  const [page, setPage] = useState(1)
  const [retry, setRetry] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [result, setResult] = useState<{ key: string; value?: ReportPage; error?: string }>()
  const key = [view, page, retry, revision].join(':')
  const current = result?.key === key ? result : null
  useEffect(() => {
    const controller = new AbortController()
    getReports(token, view, page, controller.signal).then(
      value => { if (!controller.signal.aborted) setResult({ key, value }) },
      err => { if (!controller.signal.aborted) setResult({ key, error: message(err) }) },
    )
    return () => controller.abort()
  }, [token, view, page, key])

  async function resolve(id: string, action: Decision, reason: string) {
    setBusy(true)
    try {
      await decide(token, id, action, reason)
      setNotice(actions[action])
      setPage(1)
      setRetry(n => n + 1)
    } catch (err) { setNotice(message(err)) } finally { setBusy(false) }
  }

  return <fieldset disabled={busy} className="mb-8 min-w-0 space-y-4 text-sm text-slate-800 dark:text-slate-100">
    <div className="flex flex-wrap gap-2">
      {(Object.keys(tabs) as View[]).map(tab => <button key={tab} aria-pressed={tab === view}
        className={button + ' aria-pressed:bg-blue-700 aria-pressed:text-white'}
        onClick={() => { setView(tab); setPage(1); setNotice('') }}>{tabs[tab]}</button>)}
    </div>
    {notice && <p role="status">{notice}</p>}
    {!current && <p role="status">Завантажуємо…</p>}
    {current?.error && <p role="alert">{current.error} <button className="underline" onClick={() => setRetry(n => n + 1)}>Повторити</button></p>}
    {current?.value?.data.length === 0 && <p>Записів немає.</p>}
    {current?.value?.data.map(item => <article key={item.id}
      className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 break-words dark:border-slate-700 dark:bg-slate-900">
      <time className="text-xs text-slate-500 dark:text-slate-400">{new Date(item.createdAt).toLocaleString('uk-UA')}</time>
      {'action' in item ? <>
        <h3 className="font-semibold">{actions[item.action]}</h3>
        <p>Модератор {item.moderatorId} · Об’єкт {item.targetId}</p>
        {item.reason && <p>{item.reason}</p>}
      </> : <>
        <h3 className="text-base font-semibold">{item.product.title}</h3>
        <p>{reasons[item.reason]} {item.details && '· ' + item.details}</p>
        {item.product.hiddenReason && <p>Причина приховування — {item.product.hiddenReason}</p>}
        <details>
          <summary className="cursor-pointer text-blue-700 dark:text-blue-300">Переглянути оголошення</summary>
          <p className="my-3 whitespace-pre-line">{item.product.description}</p>
          <div className="flex flex-wrap gap-2">{item.product.images.map((url, i) =>
            <img key={i} className="max-h-60 max-w-full rounded-xl" src={url} loading="lazy" referrerPolicy="no-referrer" alt={'Фото ' + (i + 1)} />)}</div>
        </details>
        {view === 'hidden' ? <button className={button} onClick={() => void resolve(item.id, 'RESTORE', '')}>Відновити оголошення</button> :
          <form className="flex flex-wrap gap-3" onSubmit={e => {
            e.preventDefault()
            void resolve(item.id, 'HIDE', String(new FormData(e.currentTarget).get('reason')))
          }}>
            <input className={field} name="reason" required maxLength={500} aria-label="Причина приховування"
              placeholder="Причина приховування для продавця" />
            <button className={button + ' text-red-600 dark:text-red-300'}>Приховати оголошення</button>
            <button type="button" className={button} onClick={() => void resolve(item.id, 'DISMISS', '')}>Відхилити скаргу</button>
          </form>}
      </>}
    </article>)}
    {(page > 1 || current?.value?.hasMore) && <div className="flex gap-2">
      <button className={button} disabled={page === 1} onClick={() => setPage(page - 1)}>Назад</button>
      <button className={button} disabled={!current?.value?.hasMore} onClick={() => setPage(page + 1)}>Далі</button>
    </div>}
  </fieldset>
}
