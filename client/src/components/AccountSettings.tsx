import { LoaderCircle, LogOut } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { newPasswordError } from '../utils/password'
import { changePassword, deleteAccount, saveAvatar, saveProfile, type CurrentProfile } from '../api/profile'

const card = 'min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-800/40 sm:p-6'
const field = 'mt-1.5 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base font-normal focus:ring-2 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-900'
const button = 'min-h-11 cursor-pointer rounded-xl bg-[#244393] px-4 py-2 font-semibold text-white hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60 dark:bg-blue-600'
const hint = 'text-sm leading-5 text-slate-600 dark:text-slate-400'
type Action = 'avatar' | 'profile' | 'password' | 'delete'

export default function AccountSettings({ student, token, onSaved }: {
  student: CurrentProfile
  token: string
  onSaved: (profile: CurrentProfile) => void
}) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState<Action | null>(null)
  const [notice, setNotice] = useState<{ action: Action; error: boolean; text: string }>()
  const [confirming, setConfirming] = useState(false)
  const [draft, setDraft] = useState({
    name: student.name, institute: student.institute ?? '', telegram: student.telegram ?? '',
    showEmail: student.showEmail ?? true, showTelegram: student.showTelegram ?? true,
  })

  async function run(action: Action, task: () => Promise<string>) {
    if (busy) return
    setBusy(action)
    setNotice(undefined)
    try {
      const text = await task()
      setNotice({ action, error: false, text })
    } catch (error) {
      setNotice({ action, error: true, text: error instanceof Error ? error.message : 'Спробуйте ще раз' })
    } finally {
      setBusy(null)
    }
  }

  function feedback(action: Action) {
    if (busy === action) return <p role="status">Зберігаємо зміни…</p>
    if (notice?.action !== action) return null
    return <p role={notice.error ? 'alert' : 'status'} className={notice.error
      ? 'text-red-700 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-300'}>{notice.text}</p>
  }

  function avatar(file: File | null) {
    void run('avatar', async () => {
      if (file && (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size >= 5242880)) {
        throw new Error('Оберіть JPEG, PNG або WebP розміром менше ніж 5 МіБ.')
      }
      const avatarUrl = await saveAvatar(token, file)
      onSaved({ ...student, avatarUrl })
      return file ? 'Фото оновлено' : 'Фото видалено'
    })
  }

  async function save() {
    const changes = Object.fromEntries(Object.entries(draft).filter(([key, value]) =>
      value !== (student[key as keyof typeof draft] ?? (typeof value === 'boolean' ? true : ''))))
    if (!Object.keys(changes).length) return 'Змін немає'
    const updated = await saveProfile(token, changes)
    onSaved(updated)
    setDraft({ ...draft, name: updated.name, telegram: updated.telegram ?? '', institute: updated.institute ?? '' })
    return 'Профіль оновлено'
  }

  return <fieldset disabled={!!busy} className="min-w-0 space-y-6 text-sm text-slate-900 dark:text-slate-100">
    <section className={card}>
      <h3 className="text-lg font-semibold">Фото профілю</h3>
      <div className="flex flex-wrap items-center gap-4">
        {student.avatarUrl && <img src={student.avatarUrl} alt="Поточне фото" className="size-16 rounded-full object-cover" />}
        <label className="min-w-0 flex-1 basis-48">
          JPEG, PNG або WebP, менше ніж 5 МіБ
          <input type="file" aria-label="Завантажити фото профілю" accept="image/jpeg,image/png,image/webp"
            className="mt-2 block w-full file:mr-3 file:cursor-pointer file:rounded-lg file:bg-blue-100 file:p-3 file:text-blue-900"
            onChange={e => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) avatar(file)
            }} />
        </label>
        {student.avatarUrl && <button type="button" className="min-h-11 cursor-pointer text-red-600 dark:text-red-300"
          onClick={() => avatar(null)}>Видалити фото</button>}
      </div>
      {feedback('avatar')}
    </section>
    <form className={card} onSubmit={e => { e.preventDefault(); void run('profile', save) }}>
      <h3 className="text-lg font-semibold">Особисті дані</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>Ім’я<input className={field} name="name" autoComplete="name" required maxLength={80} value={draft.name}
          onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
        <label>Інститут<input className={field} name="institute" maxLength={120} value={draft.institute}
          onChange={e => setDraft({ ...draft, institute: e.target.value })} /></label>
        <label>Telegram<input className={field} name="telegram" placeholder="@username" value={draft.telegram}
          onChange={e => setDraft({ ...draft, telegram: e.target.value })} /></label>
      </div>
      <h4 className="font-semibold">Контакти в оголошеннях</h4>
      <label className="flex items-center gap-3"><input className="size-5" name="showEmail" type="checkbox" checked={draft.showEmail}
        onChange={e => setDraft({ ...draft, showEmail: e.target.checked })} />Показувати електронну пошту</label>
      <label className="flex items-center gap-3"><input className="size-5" name="showTelegram" type="checkbox" checked={draft.showTelegram}
        onChange={e => setDraft({ ...draft, showTelegram: e.target.checked })} />Показувати Telegram</label>
      <p className={hint}>{!draft.showEmail && !(draft.showTelegram && draft.telegram.trim())
        ? 'Покупці не матимуть доступного способу зв’язку через оголошення.'
        : 'Вибрані контакти доступні всім відвідувачам сторінки товару.'}</p>
      <button className={button}>Зберегти зміни</button>
      {feedback('profile')}
    </form>
    <form className={card} onSubmit={e => {
      e.preventDefault()
      const data = new FormData(e.currentTarget)
      void run('password', async () => {
        const next = String(data.get('newPassword'))
        const error = newPasswordError(next)
        if (error) throw new Error(error)
        if (next !== data.get('repeat')) throw new Error('Паролі не збігаються')
        await changePassword(token, String(data.get('currentPassword')), next)
        navigate('/login', { replace: true })
        return ''
      })
    }}>
      <h3 className="text-lg font-semibold">Зміна пароля</h3>
      <p className={hint}>Після зміни пароля потрібно буде увійти знову на всіх пристроях.</p>
      <label className="block">Поточний пароль<input className={field} name="currentPassword" type="password" autoComplete="current-password" required /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>Новий пароль (від 8 символів)<input className={field} name="newPassword" type="password" autoComplete="new-password" minLength={8} required /></label>
        <label>Повторіть пароль<input className={field} name="repeat" type="password" autoComplete="new-password" required /></label>
      </div>
      <button className={button}>Змінити пароль</button>
      {feedback('password')}
    </form>
    <SignOut />
    <section className={card}>
      <h3 className="text-lg font-semibold">Видалення акаунта</h3>
      <p className={hint}>Акаунт, оголошення та обране буде видалено без можливості відновлення. Файли фото оголошень залишаться у хмарному сховищі.</p>
      {!confirming ? <button type="button" className="min-h-11 cursor-pointer font-semibold text-red-700 dark:text-red-300"
        onClick={() => setConfirming(true)}>Видалити акаунт</button> :
        <form className="space-y-4" onSubmit={e => {
          e.preventDefault()
          const password = String(new FormData(e.currentTarget).get('currentPassword'))
          void run('delete', async () => {
            await deleteAccount(token, password)
            navigate('/', { replace: true })
            return ''
          })
        }}>
          <label className="block">Для підтвердження введіть пароль<input className={field} name="currentPassword" type="password" autoComplete="current-password" required /></label>
          <div className="flex flex-wrap gap-4">
            <button type="button" className="min-h-11 cursor-pointer" onClick={() => { setConfirming(false); setNotice(undefined) }}>Скасувати</button>
            <button className="min-h-11 cursor-pointer rounded-xl bg-red-700 px-4 py-2 font-semibold text-white">Видалити назавжди</button>
          </div>
          {feedback('delete')}
        </form>}
    </section>
  </fieldset>
}

function SignOut() {
  const { logout } = useAuth()
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  async function handleSignOut() {
    setFailed(false)
    setBusy(true)
    try {
      await logout()
      window.location.replace('/')
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <section className={card} aria-labelledby="session-heading">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h3 id="session-heading" className="text-lg font-semibold">Поточний сеанс</h3>
          <p className={hint}>Після виходу ти повернешся на головну. Щоб керувати оголошеннями, увійди знову.</p>
        </div>
        <button
          type="button"
          disabled={busy}
          aria-busy={busy}
          onClick={handleSignOut}
          className="group inline-flex min-h-11 shrink-0 items-center justify-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-5 py-3 font-semibold text-[#244393] transition duration-200 enabled:hover:border-[#244393] enabled:hover:bg-[#244393] enabled:hover:text-white enabled:hover:shadow-md focus-visible:ring-2 focus-visible:ring-blue-400 motion-safe:enabled:active:scale-95 disabled:opacity-70 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-200 dark:enabled:hover:border-blue-600 dark:enabled:hover:bg-blue-600 dark:enabled:hover:text-white"
        >
          {busy ? <LoaderCircle aria-hidden="true" className="size-5 motion-safe:animate-spin" /> :
            <LogOut aria-hidden="true" className="size-5 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />}
          {busy ? 'Виходимо…' : 'Вийти з акаунта'}
        </button>
      </div>
      {failed && <p role="alert" className="text-sm text-red-700 dark:text-red-300">Не вдалося вийти. Перевірте з’єднання та повторіть спробу.</p>}
    </section>
  )
}
