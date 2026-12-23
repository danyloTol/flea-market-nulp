import { ApiError } from '../../api/http'
import { useFavorites } from '../../hooks/useFavorites'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { MapPin, Heart, ImageOff, LoaderCircle } from 'lucide-react'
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

const dateFormatter = new Intl.DateTimeFormat('uk-UA', {
  day: 'numeric', month: 'short', year: 'numeric',
})

function CatalogImage({ url, title }: { url?: string | null; title: string }) {
  const [failed, setFailed] = useState(false)
  if (!url || failed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-slate-100 px-3 text-center text-slate-500 dark:bg-slate-800 dark:text-slate-400">
        <ImageOff aria-hidden="true" className="size-8" />
        <span className="text-xs">Фото відсутнє</span>
      </div>
    )
  }
  return <img src={url} alt={title} loading="lazy" onError={() => setFailed(true)}
    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
}

export default function ProductCatalog({ title }: { title: string }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const filters: FilterState = {
    category: searchParams.get('categoryId') || 'all',
    location: searchParams.get('location') || 'all',
    priceFrom: searchParams.get('minPrice') || '',
    priceTo: searchParams.get('maxPrice') || '',
    onlyFree: searchParams.get('onlyFree') === 'true',
  }
  const requestedPage = Number(searchParams.get('page'))
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const query = createProductsQuery({
    search: searchParams.get('q')?.trim(),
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
  }, [query, requestKey, page, setSearchParams])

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

  const isCurrentResult = result?.key === requestKey
  const errorMessage = isCurrentResult && result.status === 'error' ? result.message : optionsError
  const hasError = Boolean(errorMessage)
  const isLoading = !isCurrentResult || !options
  const response = isCurrentResult && result.status === 'success' ? result.response : null
  const products = response?.data ?? []
  const pagination = response?.pagination

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="flex min-w-0 flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
        <FilterSidebar
          filters={filters}
          onChange={changeFilters}
          categories={options?.categories ?? [{ id: 'all', label: 'Усі категорії' }]}
          locations={options?.locations ?? [{ id: 'all', label: 'Будь-який корпус або гуртожиток' }]}
        />

        <section className="min-w-0 flex-1" aria-busy={!hasError && isLoading}>
          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-slate-100">
              {title}
            </h1>
            {!isLoading && !hasError && pagination && (
              <p className="mt-1 text-sm text-gray-500 dark:text-slate-400" role="status">
                Знайдено оголошень: {pagination.total}
              </p>
            )}
          </div>

          {favorites.error && (
            <p role="alert" className="mb-4 text-sm text-red-700 dark:text-red-300">
              {favorites.error}{' '}
              {favorites.reload && <button type="button" className="underline" onClick={favorites.reload}>Повторити</button>}
            </p>
          )}
          {hasError ? (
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
              Завантаження оголошень…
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
            <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((product) => {
                const isFav = favorites.has(product.id)
                const publishedAt = new Date(product.createdAt)
                const hasValidDate = !Number.isNaN(publishedAt.getTime())

                return (
                  <article
                    key={product.id}
                    className="group min-w-0 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs transition-all hover:border-gray-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                  >
                    <div className="relative aspect-4/3 overflow-hidden bg-gray-100 dark:bg-slate-800">
                      <Link to={`/product/${product.id}`}>
                        <CatalogImage url={product.images[0]} title={product.title} />
                      </Link>

                      <button
                        type="button"
                        disabled={favorites.disabled(product.id)}
                        onClick={() => void favorites.toggle(product.id)}
                        aria-label={isFav ? 'Видалити з обраного' : 'Додати в обране'}
                        aria-pressed={isFav}
                        className="absolute top-3 right-3 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/85 text-gray-700 shadow-xs backdrop-blur-xs transition-colors hover:bg-white dark:bg-slate-900/85 dark:text-slate-200 dark:hover:bg-slate-900"
                      >
                        <Heart
                          className={`h-4 w-4 ${
                            isFav ? 'fill-red-500 text-red-500' : 'text-gray-700 dark:text-slate-200'
                          }`}
                        />
                      </button>

                      {product.price === 0 && (
                        <span className="absolute bottom-3 left-3 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white shadow-xs">
                          Віддам безкоштовно
                        </span>
                      )}
                    </div>

                    <div className="p-4">
                      <span className="text-xs font-medium text-gray-500 dark:text-slate-400">
                        {product.category.name}
                      </span>

                      <Link to={`/product/${product.id}`}>
                        <h2 className="mt-1 line-clamp-2 min-w-0 break-words [overflow-wrap:anywhere] text-base font-semibold text-gray-900 transition-colors group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400">
                          {product.title}
                        </h2>
                      </Link>

                      <p className="mt-2 text-lg font-bold text-gray-900 dark:text-slate-100">
                        {product.price === 0
                          ? 'Безкоштовно'
                          : `${product.price} ₴`}
                      </p>

                      <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-xs text-gray-500 dark:border-slate-800 dark:text-slate-400">
                        <span className="inline-flex min-w-0 items-center gap-1" title={product.location}>
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-slate-500" />
                          <span className="min-w-0 [overflow-wrap:anywhere]">{product.location}</span>
                        </span>
                        {hasValidDate && (
                          <time dateTime={product.createdAt} className="shrink-0">{dateFormatter.format(publishedAt)}</time>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
          {!isLoading && !hasError && pagination && pagination.totalPages > 1 && (
            <nav aria-label="Сторінки каталогу" className="mt-6 flex flex-wrap items-center justify-center gap-4 text-sm">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => changePage(page - 1)}
                className="cursor-pointer rounded-xl border border-gray-200 bg-white px-4 py-2 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Попередня
              </button>
              <span aria-live="polite" className="text-gray-500 dark:text-slate-400">
                Сторінка {pagination.page} з {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => changePage(page + 1)}
                className="cursor-pointer rounded-xl border border-gray-200 bg-white px-4 py-2 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Наступна
              </button>
            </nav>
          )}
        </section>
      </div>
    </div>
  )
}
