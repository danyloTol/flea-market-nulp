import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { getSeller, type SellerPageData } from '../api/products'
import ListingGrid from '../components/product/ListingGrid'
import Pagination from '../components/product/Pagination'
import SellerAvatar from '../components/product/SellerAvatar'

export default function SellerPage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const requested = Number(params.get('page'))
  const page = Number.isSafeInteger(requested) && requested > 0 && requested <= 1000000 ? requested : 1
  const [retry, setRetry] = useState(0)
  return <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 text-slate-900 sm:px-6 dark:text-slate-100">
    <Link className="text-sm font-medium text-blue-700 hover:underline dark:text-blue-300" to="/catalog">← До каталогу</Link>
    <SellerResults key={JSON.stringify([id, page, retry])} id={id} page={page}
      retry={() => setRetry(n => n + 1)} changePage={n => setParams({ page: String(n) })} />
  </div>
}

function SellerResults({ id, page, retry, changePage }: {
  id: string; page: number; retry: () => void; changePage: (n: number) => void
}) {
  const [result, setResult] = useState<SellerPageData | null | 'error'>()
  useEffect(() => {
    const controller = new AbortController()
    getSeller(id, page, controller.signal).then(
      data => { if (!controller.signal.aborted) setResult(data) },
      () => { if (!controller.signal.aborted) setResult('error') },
    )
    return () => controller.abort()
  }, [id, page])
  if (result === undefined) return <p role="status">Завантажуємо профіль…</p>
  if (result === null) return <h1 className="text-2xl font-bold">Профіль продавця недоступний</h1>
  if (result === 'error') return <p role="alert">Не вдалося завантажити профіль. <button className="underline" onClick={retry}>Повторити</button></p>
  const { profile, pagination, data } = result
  return <>
    <header className="flex items-center gap-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex size-20 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-700 dark:bg-slate-800 dark:text-blue-300">
        <SellerAvatar url={profile.avatarUrl} />
      </div>
      <div className="min-w-0 space-y-1 break-words">
        <h1 className="text-2xl font-bold">{profile.name}</h1>
        {profile.institute && <p>{profile.institute}</p>}
        <p className="text-sm text-slate-500 dark:text-slate-400">На сайті з {new Date(profile.createdAt).toLocaleDateString('uk-UA')}</p>
      </div>
    </header>
    <h2 className="text-xl font-bold">Активні оголошення ({pagination.total})</h2>
    {data.length ? <ListingGrid products={data} /> : pagination.total
      ? <button className="underline" onClick={() => changePage(1)}>На першу сторінку</button>
      : <p>Продавець поки не має активних оголошень.</p>}
    <Pagination page={page} totalPages={pagination.totalPages} changePage={changePage} label="Оголошення продавця" />
  </>
}
