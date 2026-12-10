import { useEffect, useState, type FC } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import { FilterSidebar } from '../components/ui/FilterSidebar'
import ProductCard from '../components/product/ProductCard'
import { type FilterState } from '../types/filters'
import {
  createProductsQuery,
  getCatalogOptions,
  getProducts,
  type CatalogOptions,
  type ProductsResponse,
} from '../api/products'

type CatalogResult =
  | { key: string; status: 'error' }
  | { key: string; status: 'success'; response: ProductsResponse }

interface OptionsResult {
  retry: number
  options: CatalogOptions | null
  error: boolean
}

const CatalogPage: FC = () => {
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
      () => {
        if (!controller.signal.aborted) setResult({ key: requestKey, status: 'error' })
      },
    )
    return () => controller.abort()
  }, [query, requestKey, page, setSearchParams])

  useEffect(() => {
    const controller = new AbortController()
    getCatalogOptions(controller.signal).then(
      (nextOptions) => {
        if (!controller.signal.aborted) {
          setOptionsResult({ retry, options: nextOptions, error: false })
        }
      },
      () => {
        if (!controller.signal.aborted) setOptionsResult({ retry, options: null, error: true })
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
  const hasError = optionsError || (isCurrentResult && result.status === 'error')
  const isLoading = !isCurrentResult || !options
  const response = isCurrentResult && result.status === 'success' ? result.response : null
  const products = response?.data ?? []
  const pagination = response?.pagination

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col lg:flex-row lg:items-start lg:gap-8">
        {/* Бічна панель фільтрації */}
        <FilterSidebar
          filters={filters}
          onChange={changeFilters}
          categories={options?.categories ?? [{ id: 'all', label: 'Усі категорії' }]}
          locations={options?.locations ?? [{ id: 'all', label: 'Будь-який корпус або гуртожиток' }]}
        />

        {/* Сітка товарів */}
        <section className="min-w-0 flex-1" aria-busy={!hasError && isLoading}>
          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">
              Каталог оголошень
            </h1>
            {!isLoading && !hasError && pagination && (
              <p className="mt-1 text-sm text-gray-500" role="status">
                Знайдено оголошень: {pagination.total}
              </p>
            )}
          </div>

          {hasError ? (
            <div role="alert" className="rounded-2xl border border-gray-200 bg-white p-12 text-center shadow-xs">
              <p className="text-base font-medium text-gray-900">Не вдалося завантажити каталог</p>
              <p className="mt-1 text-sm text-gray-500">Перевір з’єднання та спробуй ще раз.</p>
              <button
                type="button"
                onClick={() => setRetry((value) => value + 1)}
                className="mt-4 cursor-pointer rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Спробувати ще раз
              </button>
            </div>
          ) : isLoading ? (
            <div role="status" className="flex items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-white p-12 text-sm text-gray-500 shadow-xs">
              <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin motion-reduce:animate-none" />
              Завантаження оголошень…
            </div>
          ) : products.length === 0 ? (
            <div role="status" className="rounded-2xl border border-gray-200 bg-white p-12 text-center shadow-xs">
              <p className="text-base font-medium text-gray-900">
                Нічого не знайдено за цим пошуком та фільтрами
              </p>
              <p className="mt-1 text-sm text-gray-500">
                Спробуй змінити пошук, категорію, корпус або скинути фільтри.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((product) => (
                <ProductCard
                  key={product.id}
                  product={{
                    ...product,
                    imageUrl: product.images[0],
                    category: product.category.name,
                  }}
                />
              ))}
            </div>
          )}
          {!isLoading && !hasError && pagination && pagination.totalPages > 1 && (
            <nav aria-label="Сторінки каталогу" className="mt-6 flex flex-wrap items-center justify-center gap-4 text-sm">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => changePage(page - 1)}
                className="cursor-pointer rounded-xl border border-gray-200 bg-white px-4 py-2 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Попередня
              </button>
              <span aria-live="polite" className="text-gray-500">
                Сторінка {pagination.page} з {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => changePage(page + 1)}
                className="cursor-pointer rounded-xl border border-gray-200 bg-white px-4 py-2 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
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

export default CatalogPage
