import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { MapPin, Heart, ImageOff } from 'lucide-react'
import type { Product } from '../../api/products'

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

interface Props {
  product: Product
  isFav: boolean
  disabled: boolean
  onToggle: () => void
  sold?: boolean
}

export default function ListingCard({ product, isFav, disabled, onToggle, sold }: Props) {
  const publishedAt = new Date(product.createdAt)
  const { pathname, search, state } = useLocation()
  const back = pathname.startsWith('/product/') ? state?.back : pathname + search
  const hasValidDate = !Number.isNaN(publishedAt.getTime())
  return (
    <article
      className="group min-w-0 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs transition-all hover:border-gray-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
    >
      <div className="relative aspect-4/3 overflow-hidden bg-gray-100 dark:bg-slate-800">
        <Link to={`/product/${product.id}`} state={{ back }}>
          <CatalogImage url={product.images[0]} title={product.title} />
        </Link>

        <button
          type="button"
          disabled={disabled}
          onClick={onToggle}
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

        {sold ? (
          <span className="absolute bottom-3 left-3 rounded-lg bg-slate-900/90 px-3 py-1 text-xs font-semibold text-white">Продано</span>
        ) : product.price === 0 && (
          <span className="absolute bottom-3 left-3 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white shadow-xs">
            Віддам безкоштовно
          </span>
        )}
      </div>

      <div className="p-3 sm:p-4">
        <span className="text-xs font-medium text-gray-500 dark:text-slate-400">
          {product.category.name}
          {product.condition && (product.condition === 'NEW' ? ' · Новий' : ' · Вживаний')}
        </span>

        <Link to={`/product/${product.id}`} state={{ back }}>
          <h2 className="mt-1 line-clamp-2 min-w-0 break-words [overflow-wrap:anywhere] text-sm sm:text-base font-semibold text-gray-900 transition-colors group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400">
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
}
