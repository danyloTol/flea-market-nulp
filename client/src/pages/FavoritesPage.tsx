import { useEffect, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { getFavorites, setFavorite } from '../api/favorites'
import ListingCard from '../components/product/ListingCard'
import Pagination from '../components/product/Pagination'
import { useAuth } from '../context/AuthContext'

export default function FavoritesPage() {
  const { token, user } = useAuth()
  const [params] = useSearchParams()
  const requested = Number(params.get('page'))
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1
  if (!token) {
    const next = page === 1 ? '/favorites' : `/favorites?page=${page}`
    return <Navigate replace to={'/login?next=' + encodeURIComponent(next)} />
  }
  return <SavedListings key={`${user?.id}:${page}`} token={token} page={page} />
}

function SavedListings({ token, page }: { token: string; page: number }) {
  const [, setParams] = useSearchParams()
  const [result, setResult] = useState<Awaited<ReturnType<typeof getFavorites>>>()
  const [failed, setFailed] = useState(false)
  const [revision, setRevision] = useState(0)
  const [removing, setRemoving] = useState(false)
  const [removeError, setRemoveError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)])
    getFavorites(token, page, 12, signal).then(
      response => { if (!controller.signal.aborted) setResult(response) },
      () => { if (!controller.signal.aborted) setFailed(true) },
    )
    return () => controller.abort()
  }, [token, page, revision])

  function reload() {
    setResult(undefined)
    setFailed(false)
    setRevision(value => value + 1)
  }

  async function remove(id: string) {
    setRemoving(true)
    setRemoveError(false)
    try {
      await setFavorite(token, id, false, AbortSignal.timeout(15000))
      reload()
    } catch {
      setRemoveError(true)
    } finally {
      setRemoving(false)
    }
  }

  if (result && page > Math.max(1, result.pagination.totalPages)) {
    const last = result.pagination.totalPages
    return <Navigate replace to={last > 1 ? `/favorites?page=${last}` : '/favorites'} />
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight">Обране</h1>
      {failed ? (
        <p role="alert" className="mt-6">Не вдалося завантажити обране.{' '}
          <button className="underline" onClick={reload}>Повторити</button>
        </p>
      ) : !result ? (
        <p role="status" className="mt-6">Завантажуємо обране…</p>
      ) : result.data.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white px-5 py-16 text-center dark:border-slate-800 dark:bg-slate-900">
          <Heart aria-hidden="true" className="mx-auto mb-4 size-10 text-red-500" />
          <h2 className="text-xl font-semibold">Тут поки немає оголошень</h2>
          <p className="mt-2 text-slate-600 dark:text-slate-300">Натисни на сердечко біля товару, щоб зберегти його тут.</p>
          <Link to="/catalog" className="mt-6 inline-block rounded-xl bg-[#244393] px-5 py-3 font-semibold text-white dark:bg-blue-600">Перейти до каталогу</Link>
        </div>
      ) : (
        <>
          <p className="mb-6 mt-1 text-sm text-slate-500 dark:text-slate-400">Збережено оголошень: {result.pagination.total}</p>
          {removeError && <p role="alert" className="mb-4 text-red-600 dark:text-red-400">Не вдалося видалити з обраного. Спробуйте ще раз.</p>}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-busy={removing}>
            {result.data.map(product => (
              <ListingCard key={product.id} product={product} sold={product.status === 'SOLD'}
                isFav disabled={removing} onToggle={() => void remove(product.id)} />
            ))}
          </div>
          <Pagination page={page} totalPages={result.pagination.totalPages} label="Сторінки обраного"
            changePage={value => setParams({ page: String(value) })} />
        </>
      )}
    </section>
  )
}
