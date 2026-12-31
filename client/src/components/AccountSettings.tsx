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
      setNotice({ action, error: true, text: error instanceof Error ? error.message : 'РЎРїСЂРѕР±СѓР№С‚Рµ С‰Рµ СЂР°Р·' })
    } finally {
      setBusy(null)
    }
  }

  function feedback(action: Action) {
    if (busy === action) return <p role="status">Р—Р±РµСЂС–РіР°С”РјРѕ Р·РјС–РЅРёвЂ¦</p>
    if (notice?.action !== action) return null
    return <p role={notice.error ? 'alert' : 'status'} className={notice.error
      ? 'text-red-700 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-300'}>{notice.text}</p>
  }

  function avatar(file: File | null) {
    void run('avatar', async () => {
      if (file && (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size >= 5242880)) {
        throw new Error('РћР±РµСЂС–С‚СЊ JPEG, PNG Р°Р±Рѕ WebP СЂРѕР·РјС–СЂРѕРј РјРµРЅС€Рµ РЅС–Р¶ 5 РњС–Р‘.')
      }
      const avatarUrl = await saveAvatar(token, file)
      onSaved({ ...student, avatarUrl })
      return file ? 'Р¤РѕС‚Рѕ РѕРЅРѕРІР»РµРЅРѕ' : 'Р¤РѕС‚Рѕ РІРёРґР°Р»РµРЅРѕ'
    })
  }

  async function save() {
    const changes = Object.fromEntries(Object.entries(draft).filter(([key, value]) =>
      value !== (student[key as keyof typeof draft] ?? (typeof value === 'boolean' ? true : ''))))
    if (!Object.keys(changes).length) return 'Р—РјС–РЅ РЅРµРјР°С”'
    const updated = await saveProfile(token, changes)
    onSaved(updated)
    setDraft({ ...draft, name: updated.name, telegram: updated.telegram ?? '', institute: updated.institute ?? '' })
    return 'РџСЂРѕС„С–Р»СЊ РѕРЅРѕРІР»РµРЅРѕ'
  }

  return <fieldset disabled={!!busy} className="min-w-0 space-y-6 text-sm text-slate-900 dark:text-slate-100">
    <section className={card}>
      <h3 className="text-lg font-semibold">Р¤РѕС‚Рѕ РїСЂРѕС„С–Р»СЋ</h3>
      <div className="flex flex-wrap items-center gap-4">
        {student.avatarUrl && <img src={student.avatarUrl} alt="РџРѕС‚РѕС‡РЅРµ С„РѕС‚Рѕ" className="size-16 rounded-full object-cover" />}
        <label className="min-w-0 flex-1 basis-48">
          JPEG, PNG Р°Р±Рѕ WebP, РјРµРЅС€Рµ РЅС–Р¶ 5 РњС–Р‘
          <input type="file" aria-label="Р—Р°РІР°РЅС‚Р°Р¶РёС‚Рё С„РѕС‚Рѕ РїСЂРѕС„С–Р»СЋ" accept="image/jpeg,image/png,image/webp"
            className="mt-2 block w-full file:mr-3 file:cursor-pointer file:rounded-lg file:bg-blue-100 file:p-3 file:text-blue-900"
            onChange={e => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) avatar(file)
            }} />
        </label>
        {student.avatarUrl && <button type="button" className="min-h-11 cursor-pointer text-red-600 dark:text-red-300"
          onClick={() => avatar(null)}>Р’РёРґР°Р»РёС‚Рё С„РѕС‚Рѕ</button>}
      </div>
      {feedback('avatar')}
    </section>
    <form className={card} onSubmit={e => { e.preventDefault(); void run('profile', save) }}>
      <h3 className="text-lg font-semibold">РћСЃРѕР±РёСЃС‚С– РґР°РЅС–</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>Р†РјвЂ™СЏ<input className={field} name="name" autoComplete="name" required maxLength={80} value={draft.name}
          onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
        <label>Р†РЅСЃС‚РёС‚СѓС‚<input className={field} name="institute" maxLength={120} value={draft.institute}
          onChange={e => setDraft({ ...draft, institute: e.target.value })} /></label>
        <label>Telegram<input className={field} name="telegram" placeholder="@username" value={draft.telegram}
          onChange={e => setDraft({ ...draft, telegram: e.target.value })} /></label>
      </div>
      <h4 className="font-semibold">РљРѕРЅС‚Р°РєС‚Рё РІ РѕРіРѕР»РѕС€РµРЅРЅСЏС…</h4>
      <label className="flex items-center gap-3"><input className="size-5" name="showEmail" type="checkbox" checked={draft.showEmail}
        onChange={e => setDraft({ ...draft, showEmail: e.target.checked })} />РџРѕРєР°Р·СѓРІР°С‚Рё РµР»РµРєС‚СЂРѕРЅРЅСѓ РїРѕС€С‚Сѓ</label>
      <label className="flex items-center gap-3"><input className="size-5" name="showTelegram" type="checkbox" checked={draft.showTelegram}
        onChange={e => setDraft({ ...draft, showTelegram: e.target.checked })} />РџРѕРєР°Р·СѓРІР°С‚Рё Telegram</label>
      <p className={hint}>{!draft.showEmail && !(draft.showTelegram && draft.telegram.trim())
        ? 'РџРѕРєСѓРїС†С– РЅРµ РјР°С‚РёРјСѓС‚СЊ РґРѕСЃС‚СѓРїРЅРѕРіРѕ СЃРїРѕСЃРѕР±Сѓ Р·РІвЂ™СЏР·РєСѓ С‡РµСЂРµР· РѕРіРѕР»РѕС€РµРЅРЅСЏ.'
        : 'Р’РёР±СЂР°РЅС– РєРѕРЅС‚Р°РєС‚Рё РґРѕСЃС‚СѓРїРЅС– РІСЃС–Рј РІС–РґРІС–РґСѓРІР°С‡Р°Рј СЃС‚РѕСЂС–РЅРєРё С‚РѕРІР°СЂСѓ.'}</p>
      <button className={button}>Р—Р±РµСЂРµРіС‚Рё Р·РјС–РЅРё</button>
      {feedback('profile')}
    </form>
    <form className={card} onSubmit={e => {
      e.preventDefault()
      const data = new FormData(e.currentTarget)
      void run('password', async () => {
        const next = String(data.get('newPassword'))
        const error = newPasswordError(next)
        if (error) throw new Error(error)
        if (next !== data.get('repeat')) throw new Error('РџР°СЂРѕР»С– РЅРµ Р·Р±С–РіР°СЋС‚СЊСЃСЏ')
        await changePassword(token, String(data.get('currentPassword')), next)
        navigate('/login', { replace: true })
        return ''
      })
    }}>
      <h3 className="text-lg font-semibold">Р—РјС–РЅР° РїР°СЂРѕР»СЏ</h3>
      <p className={hint}>РџС–СЃР»СЏ Р·РјС–РЅРё РїР°СЂРѕР»СЏ РїРѕС‚СЂС–Р±РЅРѕ Р±СѓРґРµ СѓРІС–Р№С‚Рё Р·РЅРѕРІСѓ РЅР° РІСЃС–С… РїСЂРёСЃС‚СЂРѕСЏС….</p>
      <label className="block">РџРѕС‚РѕС‡РЅРёР№ РїР°СЂРѕР»СЊ<input className={field} name="currentPassword" type="password" autoComplete="current-password" required /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>РќРѕРІРёР№ РїР°СЂРѕР»СЊ (РІС–Рґ 8 СЃРёРјРІРѕР»С–РІ)<input className={field} name="newPassword" type="password" autoComplete="new-password" minLength={8} required /></label>
        <label>РџРѕРІС‚РѕСЂС–С‚СЊ РїР°СЂРѕР»СЊ<input className={field} name="repeat" type="password" autoComplete="new-password" required /></label>
      </div>
      <button className={button}>Р—РјС–РЅРёС‚Рё РїР°СЂРѕР»СЊ</button>
      {feedback('password')}
    </form>
    <SignOut />
    <section className={card}>
      <h3 className="text-lg font-semibold">Р’РёРґР°Р»РµРЅРЅСЏ Р°РєР°СѓРЅС‚Р°</h3>
      <p className={hint}>РђРєР°СѓРЅС‚, РѕРіРѕР»РѕС€РµРЅРЅСЏ С‚Р° РѕР±СЂР°РЅРµ Р±СѓРґРµ РІРёРґР°Р»РµРЅРѕ Р±РµР· РјРѕР¶Р»РёРІРѕСЃС‚С– РІС–РґРЅРѕРІР»РµРЅРЅСЏ. Р¤Р°Р№Р»Рё С„РѕС‚Рѕ РѕРіРѕР»РѕС€РµРЅСЊ Р·Р°Р»РёС€Р°С‚СЊСЃСЏ Сѓ С…РјР°СЂРЅРѕРјСѓ СЃС…РѕРІРёС‰С–.</p>
      {!confirming ? <button type="button" className="min-h-11 cursor-pointer font-semibold text-red-700 dark:text-red-300"
        onClick={() => setConfirming(true)}>Р’РёРґР°Р»РёС‚Рё Р°РєР°СѓРЅС‚</button> :
        <form className="space-y-4" onSubmit={e => {
          e.preventDefault()
          const password = String(new FormData(e.currentTarget).get('currentPassword'))
          void run('delete', async () => {
            await deleteAccount(token, password)
            navigate('/', { replace: true })
            return ''
          })
        }}>
          <label className="block">Р”Р»СЏ РїС–РґС‚РІРµСЂРґР¶РµРЅРЅСЏ РІРІРµРґС–С‚СЊ РїР°СЂРѕР»СЊ<input className={field} name="currentPassword" type="password" autoComplete="current-password" required /></label>
          <div className="flex flex-wrap gap-4">
            <button type="button" className="min-h-11 cursor-pointer" onClick={() => { setConfirming(false); setNotice(undefined) }}>РЎРєР°СЃСѓРІР°С‚Рё</button>
            <button className="min-h-11 cursor-pointer rounded-xl bg-red-700 px-4 py-2 font-semibold text-white">Р’РёРґР°Р»РёС‚Рё РЅР°Р·Р°РІР¶РґРё</button>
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
  return <section className={card}>
    <button disabled={busy} onClick={async () => {
      setBusy(true)
      try {
        await logout()
        window.location.replace('/')
      } catch {
        setFailed(true)
        setBusy(false)
      }
    }} className="rounded-xl border border-slate-300 px-5 py-3 font-semibold dark:border-slate-600">Р’РёР№С‚Рё</button>
    {failed && <p role="alert">РќРµ РІРґР°Р»РѕСЃСЏ РІРёР№С‚Рё. РџРµСЂРµРІС–СЂС‚Рµ Р·вЂ™С”РґРЅР°РЅРЅСЏ С‚Р° РїРѕРІС‚РѕСЂС–С‚СЊ СЃРїСЂРѕР±Сѓ.</p>}
  </section>
}
