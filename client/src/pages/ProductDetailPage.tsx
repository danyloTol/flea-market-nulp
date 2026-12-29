import { useEffect, useState } from 'react'
import { ArrowLeft, GraduationCap, ImageOff, LoaderCircle, Mail, MapPin, Send } from 'lucide-react'
import SellerAvatar from '../components/product/SellerAvatar'
import { Link, useParams } from 'react-router-dom'
import { getProductDetails, type ProductDetails } from '../api/productDetails'
import { getSellerContact } from '../utils/sellerContact'

interface ProductImage {
  url: string
  alt: string
}

type ProductResult =
  | { key: string; status: 'success'; product: ProductDetails }
  | { key: string; status: 'not-found' }
  | { key: string; status: 'error' }

const priceFormatter = new Intl.NumberFormat('uk-UA', {
  style: 'currency',
  currency: 'UAH',
  maximumFractionDigits: 2,
})

function ProductPhoto({ image, thumbnail = false }: { image: ProductImage; thumbnail?: boolean }) {
  const [failed, setFailed] = useState(false)

  if (failed) {
    return (
      <span className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
        <ImageOff aria-hidden="true" className={thumbnail ? 'size-6' : 'size-12'} />
        {!thumbnail && <span className="text-sm">Не вдалося завантажити фото</span>}
      </span>
    )
  }

  return (
    <img
      src={image.url}
      alt={thumbnail ? '' : image.alt}
      loading={thumbnail ? 'lazy' : 'eager'}
      decoding="async"
      onError={() => setFailed(true)}
      className={`h-full w-full ${thumbnail ? 'object-cover' : 'object-contain'}`}
    />
  )
}

function ProductGallery({ images }: { images: readonly ProductImage[] }) {
  const [selectedIndex, setSelectedIndex] = useState(0)
  const selectedImage = images[selectedIndex]

  return (
    <section aria-label="Фотографії товару" className="min-w-0">
      <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {selectedImage ? (
          <ProductPhoto key={selectedImage.url} image={selectedImage} />
        ) : (
          <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
            <ImageOff aria-hidden="true" className="size-12" />
            <span>Фото відсутнє</span>
          </div>
        )}
        {images.length > 0 && (
          <span className="absolute right-3 bottom-3 rounded-full bg-slate-900/75 px-3 py-1 text-sm text-white" aria-live="polite" aria-atomic="true">
            Фото {selectedIndex + 1} з {images.length}
          </span>
        )}
      </div>

      {images.length > 1 && (
        <div role="group" aria-label="Вибрати фотографію" className="mt-4 flex min-w-0 gap-3 overflow-x-auto pb-2 sm:flex-wrap sm:overflow-x-visible">
          {images.map((image, index) => (
            <button
              key={`${image.url}-${index}`}
              type="button"
              aria-label={`Фото ${index + 1}: ${image.alt}`}
              aria-pressed={selectedIndex === index}
              onClick={() => setSelectedIndex(index)}
              className={`size-16 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 bg-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#244393] dark:bg-slate-900 dark:focus-visible:outline-blue-400 sm:size-24 ${
                selectedIndex === index
                  ? 'border-[#244393] ring-2 ring-[#244393]/15 dark:border-blue-400 dark:ring-blue-400/20'
                  : 'border-slate-200 hover:border-slate-400 dark:border-slate-700 dark:hover:border-slate-500'
              }`}
            >
              <ProductPhoto image={image} thumbnail />
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [result, setResult] = useState<ProductResult | null>(null)
  const [retry, setRetry] = useState(0)
  const requestKey = JSON.stringify([id, retry])

  useEffect(() => {
    if (!id) return
    const controller = new AbortController()
    getProductDetails(id, controller.signal).then(
      (product) => {
        if (controller.signal.aborted) return
        setResult(product
          ? { key: requestKey, status: 'success', product }
          : { key: requestKey, status: 'not-found' })
      },
      () => {
        if (!controller.signal.aborted) setResult({ key: requestKey, status: 'error' })
      },
    )
    return () => controller.abort()
  }, [id, requestKey])

  const currentResult = result?.key === requestKey ? result : null

  if (!id || currentResult?.status === 'not-found') {
    return (
      <div role="status" className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Товар не знайдено</h1>
        <p className="mt-3 text-slate-600 dark:text-slate-400">Оголошення з таким номером відсутнє або було видалене.</p>
        <Link to="/" className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-lg px-3 font-medium text-[#244393] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244393] dark:text-blue-400 dark:focus-visible:outline-blue-400">
          <ArrowLeft aria-hidden="true" className="size-4" />
          На головну
        </Link>
      </div>
    )
  }

  if (!currentResult) {
    return (
      <div role="status" aria-busy="true" className="mx-auto flex max-w-2xl items-center justify-center gap-3 px-4 py-20 text-slate-600 dark:text-slate-400 sm:px-6">
        <LoaderCircle aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />
        Завантаження оголошення…
      </div>
    )
  }

  if (currentResult.status === 'error') {
    return (
      <div role="alert" className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Не вдалося завантажити оголошення</h1>
        <p className="mt-3 text-slate-600 dark:text-slate-400">Перевір з’єднання та спробуй ще раз.</p>
        <button
          type="button"
          onClick={() => setRetry((value) => value + 1)}
          className="mt-6 inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-[#244393] px-4 py-3 font-semibold text-white hover:bg-[#1b3270] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#244393] dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          Спробувати ще раз
        </button>
        <Link to="/" className="mt-4 flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 font-medium text-[#244393] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#244393] dark:text-blue-400">
          <ArrowLeft aria-hidden="true" className="size-4" />
          На головну
        </Link>
      </div>
    )
  }

  const { product } = currentResult
  const images = product.images.map((url, index) => ({ url, alt: `${product.title} — фото ${index + 1}` }))
  const contact = getSellerContact(product.user)

  return (
    <article className="mx-auto w-full min-w-0 max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <Link to="/" className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-slate-600 hover:text-[#244393] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#244393] dark:text-slate-400 dark:hover:text-blue-400">
        <ArrowLeft aria-hidden="true" className="size-4" />
        На головну
      </Link>

      <div className="mt-3 grid min-w-0 items-start gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-10">
        <ProductGallery key={product.id} images={images} />

        <div className="min-w-0 space-y-6">
          <div>
            <h1 className="min-w-0 break-words [overflow-wrap:anywhere] text-2xl leading-tight font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">{product.title}</h1>
            <p className="mt-4 text-3xl font-bold text-[#244393] dark:text-blue-400 sm:text-4xl">
              {product.price === 0 ? 'Безкоштовно' : priceFormatter.format(product.price)}
            </p>
          </div>

          <dl className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <div>
              <dt className="text-sm text-slate-500 dark:text-slate-400">Категорія</dt>
              <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100">{product.category.name}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <MapPin aria-hidden="true" className="size-4 shrink-0" />
                Місце передачі
              </dt>
              <dd className="mt-1 break-words [overflow-wrap:anywhere] leading-6 text-slate-900 dark:text-slate-100">{product.location}</dd>
            </div>
          </dl>

          <section aria-labelledby="seller-heading" className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <h2 id="seller-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-100">Продавець</h2>
            <div className="mt-4 flex items-start gap-3">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[#244393] dark:bg-slate-800 dark:text-blue-400">
                <SellerAvatar key={product.user.avatarUrl} url={product.user.avatarUrl} />
              </span>
              <div className="min-w-0">
                <p className="font-semibold break-words text-slate-900 dark:text-slate-100">{product.user.name}</p>
                {product.userId && <Link to={'/users/' + encodeURIComponent(product.userId)}
                  className="mt-1 inline-block text-sm font-medium text-blue-700 hover:underline dark:text-blue-300">
                  Усі оголошення продавця →
                </Link>}
                {product.user.institute && (
                  <dl className="mt-2 space-y-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
                    <div>
                      <dt className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                        <GraduationCap aria-hidden="true" className="size-4 shrink-0" />
                        Інститут
                      </dt>
                      <dd className="break-words [overflow-wrap:anywhere]">{product.user.institute}</dd>
                    </div>
                  </dl>
                )}
              </div>
            </div>

            {contact ? (
              <a
                href={contact.href}
                target={contact.kind === 'telegram' ? '_blank' : undefined}
                rel={contact.kind === 'telegram' ? 'noopener noreferrer' : undefined}
                aria-label={contact.kind === 'telegram' ? 'Написати в Telegram (відкриється в новій вкладці)' : 'Написати продавцю на email'}
                className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#244393] px-4 py-3 text-center font-semibold text-white transition-colors hover:bg-[#1b3270] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#244393] dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {contact.kind === 'telegram'
                  ? <Send aria-hidden="true" className="size-5 shrink-0" />
                  : <Mail aria-hidden="true" className="size-5 shrink-0" />}
                {contact.kind === 'telegram' ? 'Написати в Telegram' : 'Написати на email'}
              </a>
            ) : (
              <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">Контакт продавця не вказано.</p>
            )}
          </section>
        </div>

        <section aria-labelledby="description-heading" className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6 lg:col-span-2">
          <h2 id="description-heading" className="text-xl font-semibold text-slate-900 dark:text-slate-100">Опис товару</h2>
          <p className="mt-4 whitespace-pre-line break-words [overflow-wrap:anywhere] leading-7 text-slate-700 dark:text-slate-300">{product.description}</p>
        </section>
      </div>
    </article>
  )
}
