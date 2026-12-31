import { ApiError } from '../../api/http'
import { useFavorites } from '../../hooks/useFavorites'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import ListingCard from './ListingCard'
import Pagination from './Pagination'
import { LoaderCircle } from 'lucide-react'
import { FilterSidebar } from '../ui/FilterSidebar'
import { type FilterState } from '../../types/filters'
import {
  createProductsQuery,
  getCatalogOptions,
  getProducts,
  type CatalogOptions,
  type ProductsResponse,
} from '../../api/products'

type CatalogResult =
  | { key: string; status: 'error'; message: string }
  | { key: string; status: 'success'; response: ProductsResponse }

interface OptionsResult {
  retry: number
  options: CatalogOptions | null
  error: string | null
}

function catalogMessage(error: unknown) {
  return error instanceof ApiError ? error.message : 'Перевірте з’єднання та спробуйте ще раз.'
}

export default function ProductCatalog({ title }: { title: string }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const filters: FilterState = {
    condition: searchParams.get('condition') || '',
    category: searchParams.get('categoryId') || 'all',
    location: searchParams.get('location') || 'all',
    priceFrom: searchParams.get('minPrice') || '',
    priceTo: searchParams.get('maxPrice') || '',
    onlyFree: searchParams.get('onlyFree') === 'true',
  }
  const reversed = !filters.onlyFree && !!filters.priceFrom && !!filters.priceTo &&
    Number(filters.priceFrom) > Number(filters.priceTo)
  const requestedPage = Number(searchParams.get('page'))
  const sortBy = searchParams.get('sortBy') === 'price' ? 'price' : 'createdAt'
  const order = searchParams.get('order') === 'asc' ? 'asc' : 'desc'
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const query = createProductsQuery({
    sortBy: sortBy === 'price' ? sortBy : undefined,
    order: order === 'asc' ? order : undefined,
    search: searchParams.get('q')?.trim(),
    condition: filters.condition,
    categoryId: filters.category === 'all' ? undefined : filters.category,
    location: filters.location === 'all' ? undefined : filters.location,
    minPrice: filters.onlyFree ? '0' : filters.priceFrom,
    maxPrice: filters.onlyFree ? '0' : filters.priceTo,
    page,
    limit: 12,
  })
  const [result, setResult] = useState<CatalogResult | null>(null)
  const [optionsResult, setOptionsResult] = useState<OptionsResult | null>(null)
  const [retry, setRetry] = useState(0)
  const favorites = useFavorites()
  const requestKey = `${retry}:${query}`
  const options = optionsResult?.retry === retry ? optionsResult.options : null
  const optionsError = optionsResult?.retry === retry && optionsResult.error

  useEffect(() => {
    const controller = new AbortController()
    if (reversed) return
    getProducts(query, controller.signal).then(
      (response) => {
        if (controller.signal.aborted) return
        const lastPage = Math.max(1, response.pagination.totalPages)
        if (page > lastPage) {
          setSearchParams((previous) => {
            const next = new URLSearchParams(previous)
            next.set('page', String(lastPage))
            return next
          }, { replace: true })
          return
        }
        setResult({ key: requestKey, status: 'success', response })
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setResult({ key: requestKey, status: 'error', message: catalogMessage(error) })
      },
    )
    return () => controller.abort()
  }, [query, requestKey, page, setSearchParams, reversed])

  useEffect(() => {
    const controller = new AbortController()
    getCatalogOptions(controller.signal).then(
      (nextOptions) => {
        if (!controller.signal.aborted) {
          setOptionsResult({ retry, options: nextOptions, error: null })
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setOptionsResult({ retry, options: null, error: catalogMessage(error) })
      },
    )
    return () => controller.abort()
  }, [retry])

  const changeFilters = (nextFilters: FilterState) => {
    const next = new URLSearchParams(searchParams)
    const values = {
      condition: nextFilters.condition,
      categoryId: nextFilters.category === 'all' ? '' : nextFilters.category,
      location: nextFilters.location === 'all' ? '' : nextFilters.location,
      minPrice: nextFilters.priceFrom,
      maxPrice: nextFilters.priceTo,
      onlyFree: nextFilters.onlyFree ? 'true' : '',
    }
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    next.delete('page')
    setSearchParams(next)
  }

  const changePage = (nextPage: number) => {
    const next = new URLSearchParams(searchParams)
    next.set('page', String(nextPage))
    setSearchParams(next)
  }

  const [slowKey, setSlowKey] = useState<string | null>(null)
  useEffect(() => {
    if (reversed || result?.key === requestKey) return
    const timer = window.setTimeout(() => setSlowKey(requestKey), 6000)
    return () => window.clearTimeout(timer)
  }, [requestKey, result, reversed])

  const isCurrentResult = result?.key === requestKey
  const errorMessage = isCurrentResult && result.status === 'error' ? result.message : null
  const hasError = Boolean(errorMessage)
  const isLoading = !reversed && !isCurrentResult
  const response = isCurrentResult && result.status === 'success' ? result.response : null
  const products = response?.data ?? []
  const pagination = response?.pagination
  const labels: Record<string, string> = {
    q: 'Пошук: ' + searchParams.get('q'),
    categoryId: options?.categories.find(c => c.id === filters.category)?.label ?? 'Категорія',
    location: filters.location,
    condition: filters.condition === 'NEW' ? 'Новий' : 'Вживаний',
    onlyFree: 'Безкоштовні',
    minPrice: 'Від ' + filters.priceFrom + ' грн',
    maxPrice: 'До ' + filters.priceTo + ' грн',
  }
  const active = Object.keys(labels).filter(k => k === 'onlyFree' ? filters.onlyFree : searchParams.get(k))

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="flex min-w-0 flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
        <FilterSidebar
          total={pagination?.total}
          filters={filters}
          onChange={changeFilters}
          categories={options?.categories ?? [{ id: 'all', label: 'Усі категорії' }]}
          locations={options?.locations ?? [{ id: 'all', label: 'Будь-який корпус або гуртожиток' }]}
        />

        <section className="min-w-0 flex-1" aria-busy={!hasError && isLoading}>
          {!!active.length && <div className="mb-4 flex flex-wrap gap-2">
            {active.map(k => <button key={k} className="max-w-full rounded-full bg-blue-50 px-3 py-2 text-sm break-all text-blue-800 dark:bg-blue-950 dark:text-blue-200"
              onClick={() => {
                const next = new URLSearchParams(searchParams)
                next.delete(k)
                next.delete('page')
                setSearchParams(next)
              }}>{labels[k]} ×</button>)}
            <button className="text-sm underline" onClick={() => setSearchParams({})}>Очистити все</button>
          </div>}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-slate-100">
              {title}
            </h1>
            {!reversed && !isLoading && !hasError && pagination && (
              <p className="mt-1 text-sm text-gray-500 dark:text-slate-400" role="status">
                Знайдено оголошень: {pagination.total}
              </p>
            )}
            </div>
            <select aria-label="Сортування" value={sortBy + '-' + order}
              className="min-h-11 max-w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              onChange={event => {
                const [field, direction] = event.target.value.split('-')
                const next = new URLSearchParams(searchParams)
                next.delete('page')
                if (field === 'price') next.set('sortBy', field)
                else next.delete('sortBy')
                if (direction === 'asc') next.set('order', direction)
                else next.delete('order')
                setSearchParams(next)
              }}>
              <option value="createdAt-desc">Спочатку новіші</option>
              <option value="createdAt-asc">Спочатку старіші</option>
              <option value="price-asc">Спочатку дешевші</option>
              <option value="price-desc">Спочатку дорожчі</option>
            </select>
          </div>

          {favorites.error && (
            <p role="alert" className="mb-4 text-sm text-red-700 dark:text-red-300">
              {favorites.error}{' '}
              {favorites.reload && <button type="button" className="underline" onClick={favorites.reload}>Повторити</button>}
            </p>
          )}
          {optionsError && !hasError && (
            <p role="status" className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
              Фільтри тимчасово недоступні.{' '}
              <button type="button" className="underline" onClick={() => setRetry(value => value + 1)}>Повторити</button>
            </p>
          )}
          {reversed ? (
            <div role="alert" className="rounded-xl border border-amber-400 p-5">
              Мінімальна ціна перевищує максимальну.{' '}
              <button type="button" className="font-medium underline" onClick={() => changeFilters({
                ...filters, priceFrom: filters.priceTo, priceTo: filters.priceFrom,
              })}>Поміняти місцями</button>
            </div>
          ) : hasError ? (
            <div role="alert" className="rounded-2xl border border-gray-200 bg-white px-4 py-10 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-12">
              <p className="text-base font-medium text-gray-900 dark:text-slate-100">Не вдалося завантажити каталог</p>
              <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">{errorMessage}</p>
              <button
                type="button"
                onClick={() => setRetry((value) => value + 1)}
                className="mt-4 cursor-pointer rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Спробувати ще раз
              </button>
            </div>
          ) : isLoading ? (
            <div role="status" className="flex items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-white px-4 py-10 text-sm text-gray-500 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 sm:p-12">
              <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin motion-reduce:animate-none" />
              {slowKey === requestKey ? 'Сервер відповідає довше, ніж зазвичай. Після перерви запуск може тривати близько хвилини.' : 'Завантаження оголошень…'}
            </div>
          ) : products.length === 0 ? (
            <div role="status" className="rounded-2xl border border-gray-200 bg-white px-4 py-10 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-12">
              <p className="text-base font-medium text-gray-900 dark:text-slate-100">
                Нічого не знайдено за цим пошуком та фільтрами
              </p>
              <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
                Спробуй змінити пошук, категорію, корпус або скинути фільтри.
              </p>
            </div>
          ) : (
            <div className="grid min-w-0 grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 xl:grid-cols-3">
              {products.map(product => (
                <ListingCard key={product.id} product={product} isFav={favorites.has(product.id)}
                  disabled={favorites.disabled(product.id)} onToggle={() => void favorites.toggle(product.id)} />
              ))}
            </div>
          )}
          {!reversed && !isLoading && !hasError && pagination && pagination.totalPages > 1 && (
            <Pagination page={pagination.page} totalPages={pagination.totalPages}
              changePage={changePage} label="Сторінки каталогу" />
          )}
        </section>
      </div>
    </div>
  )
}
