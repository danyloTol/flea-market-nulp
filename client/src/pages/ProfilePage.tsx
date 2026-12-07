import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CalendarDays,
  GraduationCap,
  Image as ImageIcon,
  LoaderCircle,
  Mail,
  MapPin,
  PackageOpen,
  Plus,
  Send,
  UserRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { changeProductStatus, deleteProfileProduct, getCurrentProfile, getOwnProducts, ProfileApiError, type CurrentProfile, type ProfileProduct } from '../api/profile'

export type StudentProfile = {
  name: string
  email?: string | null
  telegram?: string | null
  institute?: string | null
  avatarUrl?: string | null
}

export type ListingStatus = 'active' | 'sold'

export type StudentListing = {
  id: string | number
  title: string
  price: number
  status: ListingStatus
  imageUrl?: string | null
  location?: string | null
  createdAt?: string | null
}

type ProfilePageProps = {
  student: StudentProfile
  listings: readonly StudentListing[]
  listingsLoading: boolean
  listingsError: boolean
  onRetryListings: () => void
  busyId: string | number | null
  actionError: string | null
  onStatusChange: (listing: StudentListing) => void
  onDelete: (listing: StudentListing) => void
}

type StatusFilter = 'all' | ListingStatus

const statusInfo: Record<ListingStatus, { label: string; classes: string }> = {
  active: { label: 'Активне', classes: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  sold: { label: 'Продано', classes: 'bg-slate-100 text-slate-700 ring-slate-200' },
}

const statusFilters: readonly { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Усі' },
  { value: 'active', label: 'Активні' },
  { value: 'sold', label: 'Продані' },
]

const priceFormatter = new Intl.NumberFormat('uk-UA', {
  style: 'currency',
  currency: 'UAH',
  maximumFractionDigits: 0,
})

const dateFormatter = new Intl.DateTimeFormat('uk-UA', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

function displayDate(value: string | null | undefined): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : dateFormatter.format(date)
}

function ProfileValue({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof UserRound
  label: string
  value: string | null | undefined
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white text-[#244393] ring-1 ring-slate-200">
        <Icon aria-hidden="true" className="size-[18px]" />
      </span>
      <div className="min-w-0">
        <dt className="text-xs font-medium text-slate-500">{label}</dt>
        <dd className="mt-1 break-words text-sm font-medium text-slate-900">
          {value?.trim() || 'Не вказано'}
        </dd>
      </div>
    </div>
  )
}

function ListingCard({ listing, disabled, pending, onStatusChange, onDelete }: {
  listing: StudentListing
  disabled: boolean
  pending: boolean
  onStatusChange: () => void
  onDelete: () => void
}) {
  const date = displayDate(listing.createdAt)
  const imageUrl = listing.imageUrl?.trim()
  const { label, classes } = statusInfo[listing.status]

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md sm:flex-row">
      <div className="flex h-44 w-full shrink-0 items-center justify-center bg-slate-100 sm:h-auto sm:w-44">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={listing.title}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center gap-2 text-slate-400">
            <ImageIcon aria-hidden="true" className="size-9" strokeWidth={1.4} />
            <span className="text-xs">Без фото</span>
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="min-w-0 flex-1 break-words text-base font-semibold text-slate-900 sm:text-lg">
            {listing.title}
          </h3>
          <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${classes}`}>
            {label}
          </span>
        </div>
        <p className="text-lg font-bold text-[#244393] sm:text-xl">
          {listing.price === 0 ? 'Безкоштовно' : priceFormatter.format(listing.price)}
        </p>
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-500">
          {listing.location && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin aria-hidden="true" className="size-4" />
              {listing.location}
            </span>
          )}
          {date && (
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays aria-hidden="true" className="size-4" />
              {date}
            </span>
          )}
        </div>
        <Link
          to={`/product/${encodeURIComponent(String(listing.id))}`}
          className="mt-auto inline-flex w-fit items-center rounded-lg text-sm font-semibold text-[#244393] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#244393]"
        >
          Переглянути оголошення
        </Link>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={onStatusChange}
            className="min-h-10 cursor-pointer rounded-lg border border-slate-200 px-3 text-sm font-semibold text-[#244393] hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244393] disabled:cursor-wait disabled:opacity-50"
          >
            {listing.status === 'active' ? 'Позначити проданим' : 'Зробити активним'}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onDelete}
            className="min-h-10 cursor-pointer rounded-lg border border-red-200 px-3 text-sm font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:cursor-wait disabled:opacity-50"
          >
            Видалити
          </button>
        </div>
        {pending && <p role="status" className="text-xs text-slate-500">Оновлення оголошення…</p>}
      </div>
    </article>
  )
}

function ProfileContent({
  student,
  listings,
  listingsLoading,
  listingsError,
  onRetryListings,
  busyId,
  actionError,
  onStatusChange,
  onDelete,
}: ProfilePageProps) {
  const [filter, setFilter] = useState<StatusFilter>('all')
  const filteredListings = listings.filter(
    (listing) => filter === 'all' || listing.status === filter,
  )

  const initials = student.name.trim().charAt(0).toUpperCase() || '?'

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <nav aria-label="Навігаційний ланцюжок" className="mb-6 flex items-center gap-2 text-sm text-slate-500">
        <Link to="/" className="rounded hover:text-[#244393] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244393]">
          Головна
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="font-medium text-slate-900">Мій профіль</span>
      </nav>

      <section aria-labelledby="student-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="h-20 bg-[#244393] sm:h-28" aria-hidden="true" />
        <div className="px-5 pb-6 sm:px-8 sm:pb-8">
          <div className="-mt-9 flex items-end gap-4">
            <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-4 border-white bg-blue-100 text-2xl font-bold text-[#244393] shadow-sm sm:size-24">
              {student.avatarUrl ? (
                <img src={student.avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <span aria-hidden="true">{initials}</span>
              )}
            </div>
            <span className="pb-2 text-xs font-medium uppercase tracking-wider text-slate-500">Студентський профіль</span>
          </div>
          <h1 id="student-heading" className="mt-4 break-words text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {student.name}
          </h1>
          <p className="mt-1 text-sm text-slate-500">Ваші контакти та інформація про навчання</p>
          <dl className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <ProfileValue icon={Mail} label="Електронна пошта" value={student.email} />
            <ProfileValue icon={Send} label="Telegram" value={student.telegram} />
            <ProfileValue icon={GraduationCap} label="Інститут" value={student.institute} />
          </dl>
        </div>
      </section>

      <section aria-labelledby="listings-heading" aria-busy={listingsLoading || busyId !== null} className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm sm:mt-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-5 sm:px-8">
          <div>
            <h2 id="listings-heading" className="text-lg font-bold text-slate-900 sm:text-xl">Мої оголошення</h2>
            {!listingsLoading && !listingsError && <p className="mt-1 text-sm text-slate-500">Усього: {listings.length}</p>}
          </div>
          <Link
            to="/create"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#244393] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1c3474] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244393]"
          >
            <Plus aria-hidden="true" className="size-4" />
            Подати оголошення
          </Link>
        </div>

        {actionError && <p role="alert" className="mx-5 mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700 sm:mx-8">{actionError}</p>}

        <div className="border-b border-slate-100 px-5 pt-4 sm:px-8">
          <div className="inline-flex border-b-2 border-[#244393] pb-3 text-sm font-semibold text-[#244393]">
            Мої оголошення
          </div>
        </div>
        <div className="px-5 pt-5 sm:px-8">
          <div aria-label="Фільтр за статусом" className="flex flex-wrap gap-2">
            {statusFilters.map(({ value, label }) => {
              const selected = filter === value
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setFilter(value)}
                  className={`min-h-9 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244393] sm:text-sm ${selected ? 'border-[#244393] bg-[#244393] text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:text-[#244393]'}`}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>

        {listingsLoading ? (
          <p role="status" className="flex items-center justify-center gap-2 px-6 py-14 text-sm text-slate-600">
            <LoaderCircle aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />
            Завантаження оголошень…
          </p>
        ) : listingsError ? (
          <div role="alert" className="px-6 py-14 text-center text-sm text-slate-600">
            <p>Не вдалося завантажити ваші оголошення.</p>
            <button type="button" onClick={onRetryListings} className="mt-4 min-h-11 cursor-pointer rounded-xl bg-[#244393] px-5 font-semibold text-white hover:bg-[#1c3474] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244393]">
              Спробувати ще раз
            </button>
          </div>
        ) : filteredListings.length ? (
          <div className="grid gap-4 p-5 sm:p-8 lg:grid-cols-2">
            {filteredListings.map((listing) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                disabled={busyId !== null}
                pending={busyId === listing.id}
                onStatusChange={() => onStatusChange(listing)}
                onDelete={() => onDelete(listing)}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center px-6 py-14 text-center sm:py-20">
            <span className="flex size-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <PackageOpen aria-hidden="true" className="size-8" strokeWidth={1.5} />
            </span>
            <h3 className="mt-5 text-lg font-semibold text-slate-900">
              {filter === 'all' ? 'У вас ще немає оголошень' : 'Немає оголошень із таким статусом'}
            </h3>
            <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
              {filter === 'all'
                ? 'Створіть перше оголошення, щоб воно з’явилося тут.'
                : 'Спробуйте вибрати інший статус або переглянути всі оголошення.'}
            </p>
            {filter === 'all' && (
              <Link to="/create" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#244393] px-5 text-sm font-semibold text-white hover:bg-[#1c3474] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244393]">
                <Plus aria-hidden="true" className="size-4" />
                Створити перше оголошення
              </Link>
            )}
            {filter !== 'all' && (
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="mt-5 rounded-lg text-sm font-semibold text-[#244393] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244393]"
              >
                Показати всі
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  )
}

function LoginRequired() {
  return (
    <div className="mx-auto flex min-h-[50vh] w-full max-w-7xl items-center justify-center px-4 py-14 sm:px-6 lg:px-8">
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm sm:px-10">
        <span className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-blue-50 text-[#244393]">
          <UserRound aria-hidden="true" className="size-8" />
        </span>
        <h1 className="mt-6 text-2xl font-bold tracking-tight text-slate-900">Особистий профіль</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Увійдіть, щоб переглядати свої дані та статуси оголошень.</p>
        <Link to="/login" className="mt-7 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#244393] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#1c3474] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244393]">
          Увійти
        </Link>
      </section>
    </div>
  )
}

function toListing(product: ProfileProduct): StudentListing {
  return {
    id: product.id, title: product.title, price: product.price,
    status: product.status === 'ACTIVE' ? 'active' : 'sold',
    imageUrl: product.images[0], location: product.location, createdAt: product.createdAt,
  }
}

type ProfileResult = { retry: number; profile: CurrentProfile } | { retry: number; error: true }
type ListingsResult = { retry: number; products: ProfileProduct[] } | { retry: number; error: true }

function AuthenticatedProfile({ token, onUnauthorized, onProfileLoaded }: {
  token: string
  onUnauthorized: () => void
  onProfileLoaded: (profile: CurrentProfile) => void
}) {
  const [retryProfile, setRetryProfile] = useState(0)
  const [retryListings, setRetryListings] = useState(0)
  const [profileResult, setProfileResult] = useState<ProfileResult | null>(null)
  const [listingsResult, setListingsResult] = useState<ListingsResult | null>(null)
  const [busyId, setBusyId] = useState<string | number | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const mutation = useRef<AbortController | null>(null)
  const profile = profileResult?.retry === retryProfile && 'profile' in profileResult ? profileResult.profile : null
  const profileError = profileResult?.retry === retryProfile && 'error' in profileResult

  useEffect(() => {
    const controller = new AbortController()
    getCurrentProfile(token, controller.signal).then(
      (nextProfile) => {
        if (!controller.signal.aborted) {
          setProfileResult({ retry: retryProfile, profile: nextProfile })
          onProfileLoaded(nextProfile)
        }
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        if (error instanceof ProfileApiError && [401, 403, 404].includes(error.status)) onUnauthorized()
        else setProfileResult({ retry: retryProfile, error: true })
      },
    )
    return () => controller.abort()
  }, [token, retryProfile, onUnauthorized, onProfileLoaded])

  useEffect(() => {
    if (!profile) return
    const controller = new AbortController()
    getOwnProducts(token, controller.signal).then(
      (products) => {
        if (controller.signal.aborted) return
        if (products.some((product) => product.userId !== profile.id)) {
          setListingsResult({ retry: retryListings, error: true })
          return
        }
        setListingsResult({ retry: retryListings, products })
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        if (error instanceof ProfileApiError && [401, 403].includes(error.status)) onUnauthorized()
        else setListingsResult({ retry: retryListings, error: true })
      },
    )
    return () => controller.abort()
  }, [token, profile, retryListings, onUnauthorized])

  useEffect(() => () => mutation.current?.abort(), [])

  const performAction = async (listing: StudentListing, remove: boolean) => {
    if (mutation.current || !profile) return
    if (remove && !window.confirm(`Видалити оголошення «${listing.title}»? Цю дію неможливо скасувати.`)) return
    const controller = new AbortController()
    mutation.current = controller
    setBusyId(listing.id)
    setActionError(null)
    try {
      const id = String(listing.id)
      if (remove) {
        await deleteProfileProduct(token, id, controller.signal)
        if (!controller.signal.aborted) {
          setListingsResult((previous) => previous && 'products' in previous
            ? { ...previous, products: previous.products.filter((product) => product.id !== id) } : previous)
        }
      } else {
        const updated = await changeProductStatus(token, id, listing.status === 'active' ? 'SOLD' : 'ACTIVE', controller.signal)
        if (controller.signal.aborted) return
        if (updated.userId !== profile.id) throw new Error('Некоректна відповідь сервера')
        setListingsResult((previous) => previous && 'products' in previous
          ? { ...previous, products: previous.products.map((product) => product.id === id ? updated : product) } : previous)
      }
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof ProfileApiError && error.status === 401) onUnauthorized()
      else {
        setActionError(error instanceof ProfileApiError ? error.message : 'Не вдалося виконати дію. Спробуйте ще раз.')
        // A 403 can mean either lost ownership or an expired JWT. Check /me
        // rather than treating a forbidden operation as a successful mutation.
        if (error instanceof ProfileApiError && error.status === 403) setRetryProfile((value) => value + 1)
      }
    } finally {
      if (!controller.signal.aborted) {
        mutation.current = null
        setBusyId(null)
      }
    }
  }

  if (profileError) {
    return (
      <div role="alert" className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6">
        <h1 className="text-2xl font-bold text-slate-900">Не вдалося завантажити профіль</h1>
        <p className="mt-3 text-slate-600">Перевірте з’єднання та спробуйте ще раз.</p>
        <button type="button" onClick={() => setRetryProfile((value) => value + 1)} className="mt-6 min-h-11 cursor-pointer rounded-xl bg-[#244393] px-5 font-semibold text-white hover:bg-[#1c3474] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244393]">
          Спробувати ще раз
        </button>
      </div>
    )
  }
  if (!profile) {
    return (
      <p role="status" className="mx-auto flex max-w-2xl items-center justify-center gap-2 px-4 py-20 text-slate-600">
        <LoaderCircle aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />
        Завантаження профілю…
      </p>
    )
  }

  const currentListings = listingsResult?.retry === retryListings ? listingsResult : null
  return (
    <ProfileContent
      student={profile}
      listings={currentListings && 'products' in currentListings ? currentListings.products.map(toListing) : []}
      listingsLoading={!currentListings}
      listingsError={!!currentListings && 'error' in currentListings}
      onRetryListings={() => setRetryListings((value) => value + 1)}
      busyId={busyId}
      actionError={actionError}
      onStatusChange={(listing) => { void performAction(listing, false) }}
      onDelete={(listing) => { void performAction(listing, true) }}
    />
  )
}

export default function ProfilePage() {
  const { token, logout, signIn } = useAuth()
  const updateUser = useCallback((profile: CurrentProfile) => {
    if (!token) return
    try { signIn(token, { name: profile.name }) } catch { /* Profile data remains available if its cache cannot be saved. */ }
  }, [token, signIn])
  return token
    ? <AuthenticatedProfile key={token} token={token} onUnauthorized={logout} onProfileLoaded={updateUser} />
    : <LoginRequired />
}
