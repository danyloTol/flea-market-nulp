import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { getProductDetails } from '../api/productDetails'
import { editProduct, type CreateProductPayload } from '../api/products'
import ListingForm from '../components/product/ListingForm'
import { useAuth } from '../context/AuthContext'

type Result = { initial: CreateProductPayload } | { error: string; retry?: boolean }

export default function EditListingPage() {
  const { id = '' } = useParams()
  const { token, user } = useAuth()
  const path = `/product/${encodeURIComponent(id)}/edit`
  if (!token || !user?.id) return <Navigate replace to={'/login?next=' + encodeURIComponent(path)} />
  return <Editor key={user.id + ':' + id} id={id} owner={user.id} token={token} />
}

function Editor({ id, owner, token }: { id: string; owner: string; token: string }) {
  const navigate = useNavigate()
  const [result, setResult] = useState<Result>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)])
    getProductDetails(id, signal).then(product => {
      if (controller.signal.aborted) return
      if (!product) return setResult({ error: 'Оголошення не знайдено.' })
      if (product.id !== id || !product.userId || !product.categoryId) {
        return setResult({ error: 'Отримано неповні дані оголошення.', retry: true })
      }
      if (product.userId !== owner) return setResult({ error: 'Редагувати можна лише власні оголошення.' })
      const { title, description, price, location, categoryId, images } = product
      setResult({ initial: { title, description, price, location, categoryId, images, condition: product.condition ?? null } })
    }, () => {
      if (!controller.signal.aborted) setResult({ error: 'Не вдалося завантажити оголошення.', retry: true })
    })
    return () => controller.abort()
  }, [id, owner, attempt])

  if (!result) return <p role="status" className="p-8 text-center">Завантажуємо оголошення…</p>
  if ('error' in result) return (
    <section className="mx-auto max-w-xl px-4 py-16 text-center">
      <h1 className="mb-3 text-xl font-bold">Редагування недоступне</h1>
      <p role="alert">{result.error}</p>
      <div className="mt-6 flex justify-center gap-4">
        {result.retry && <button className="underline" onClick={() => {
          setResult(undefined)
          setAttempt(value => value + 1)
        }}>Повторити</button>}
        <Link className="underline" to="/profile">До профілю</Link>
      </div>
    </section>
  )

  return <ListingForm initial={result.initial} token={token} onSave={async values => {
    await editProduct(id, result.initial, values, token)
    navigate('/product/' + encodeURIComponent(id), { replace: true })
  }} />
}
