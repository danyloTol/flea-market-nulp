import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ChevronLeft, ChevronRight, Armchair, Bike, BookOpen, Dumbbell, Footprints, Guitar, House, Laptop, MapPin, Microwave, Package, Palette, Pencil, Search, Shirt, Smartphone, Users, type LucideIcon } from 'lucide-react'
import { getCategories, getProducts, type Product, type ProductCategory } from '../api/products'
import { useFavorites } from '../hooks/useFavorites'
import { ListingCollection } from '../components/product/ListingGrid'

const icons: Record<string, LucideIcon> = {
  textbooks: BookOpen, stationery: Pencil, electronics: Smartphone, computers: Laptop,
  appliances: Microwave, dorm: House, furniture: Armchair, clothing: Shirt,
  shoes: Footprints, sport: Dumbbell, music: Guitar, hobbies: Palette, transport: Bike, other: Package,
}

function Shelf({ free = false, favorites }: { free?: boolean; favorites: ReturnType<typeof useFavorites> }) {
  const [items, setItems] = useState<Product[] | null>()
  useEffect(() => {
    const controller = new AbortController()
    getProducts(free ? 'page=1&limit=4&maxPrice=0' : 'page=1&limit=8', controller.signal).then(
      result => { if (!controller.signal.aborted) setItems(result.data) },
      () => { if (!controller.signal.aborted) setItems(null) },
    )
    return () => controller.abort()
  }, [free])
  if (free && (items === null || items?.length === 0)) return null
  return <section>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-2xl font-bold tracking-tight">{free ? 'Віддам безкоштовно' : 'Свіжі оголошення'}</h2>
      <Link className="flex items-center gap-2 text-sm font-semibold text-blue-700 dark:text-blue-300" to={free ? '/catalog?onlyFree=true' : '/catalog'}>Переглянути всі <ArrowRight size={17}/></Link>
    </div>
    {items === undefined ? <div role="status" aria-label="Завантаження оголошень" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {[1,2,3,4].map(i => <div key={i} className="aspect-square rounded-2xl bg-slate-200 motion-safe:animate-pulse dark:bg-slate-800" />)}
    </div> : items === null ? <p role="alert">Не вдалося завантажити оголошення. <Link to="/catalog" className="underline">Відкрити каталог</Link></p>
      : items.length ? <ListingCollection favorites={favorites} products={items} /> : <Link to="/create">Додайте перше оголошення →</Link>}
  </section>
}

export default function HomePage() {
  const favorites = useFavorites()
  const navigate = useNavigate()
  const [categories, setCategories] = useState<ProductCategory[]>([])
  useEffect(() => {
    const controller = new AbortController()
    getCategories(controller.signal).then(setCategories, () => {})
    return () => controller.abort()
  }, [])
  return <div className="mx-auto max-w-7xl space-y-10 px-4 py-6 text-slate-900 sm:px-6 lg:px-8 dark:text-slate-100">
    <section className="relative isolate overflow-hidden rounded-3xl bg-linear-to-br from-blue-50 via-indigo-50 to-blue-100 px-5 py-10 sm:p-12 lg:p-16 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950">
      <div aria-hidden="true" className="hero-icons absolute top-1/2 right-[5%] -z-10 hidden size-80 -translate-y-1/2 rotate-6 rounded-full bg-blue-200/50 ring-32 ring-blue-200/25 lg:grid lg:place-items-center dark:bg-blue-900/50 dark:ring-blue-800/25">
        <BookOpen className="size-44 -rotate-12 text-[#244393] dark:text-blue-300" strokeWidth={1.3}/>
        <Guitar className="absolute -top-3 right-4 size-24 rotate-6 rounded-3xl bg-amber-200 p-5 text-amber-950 shadow-lg"/>
        <Bike className="absolute bottom-1 left-0 size-28 -rotate-12 rounded-3xl bg-white p-5 text-blue-900 shadow-lg"/>
        <Smartphone className="absolute right-2 bottom-4 size-20 rounded-2xl bg-teal-200 p-4 text-teal-950 shadow-lg"/>
      </div>
      <span className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#244393] dark:bg-blue-950 dark:text-blue-200">Свої речі — своїм людям</span>
      <h1 className="mt-6 text-4xl leading-tight font-bold tracking-tight sm:text-5xl xl:text-6xl">Те, що треба.<br/><span className="text-[#244393] dark:text-blue-300">Від тих, хто поруч.</span></h1>
      <p className="mt-4 max-w-lg leading-7 text-slate-600 dark:text-slate-300">Купуй, продавай та віддавай речі у спільноті Львівської політехніки. Без зайвих посередників — просто між студентами.</p>
      <form className="mt-6 flex max-w-lg items-center rounded-2xl bg-white p-1.5 shadow-sm focus-within:ring-2 focus-within:ring-blue-500 focus-within:ring-offset-2 dark:focus-within:ring-offset-slate-900 dark:bg-slate-800" onSubmit={e => {
        e.preventDefault()
        const q = String(new FormData(e.currentTarget).get('q')).trim()
        navigate(q ? '/catalog?q=' + encodeURIComponent(q) : '/catalog')
      }}>
        <input type="search" name="q" maxLength={100} aria-label="Знайти товар" placeholder="Що шукаєш?" className="min-w-0 flex-1 rounded-xl px-3 py-2 focus-visible:outline-none"/>
        <button className="flex items-center gap-2 rounded-xl bg-[#244393] px-4 py-3 font-medium text-white hover:bg-blue-800"><Search size={18}/>Знайти</button>
      </form>
      <div className="mt-5 flex flex-wrap gap-4 text-sm"><span className="flex items-center gap-2"><Users size={16}/>Студентська спільнота</span><span className="flex items-center gap-2"><MapPin size={16}/>Зустрічайтеся в кампусі</span></div>
    </section>
    {!!categories.length && <CategoryRail categories={categories} />}
    <Shelf favorites={favorites}/><Shelf free favorites={favorites}/>
  </div>
}

function CategoryRail({ categories }: { categories: ProductCategory[] }) {
  const rail = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: false })

  useEffect(() => {
    const el = rail.current
    if (!el) return
    const update = () => {
      const start = el.scrollLeft <= 1
      const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1
      setEdges(prev => prev.start === start && prev.end === end ? prev : { start, end })
    }
    const observer = new ResizeObserver(update)
    observer.observe(el)
    el.addEventListener('scroll', update)
    update()
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', update)
    }
  }, [categories])

  function move(direction: number) {
    const el = rail.current
    if (el) el.scrollBy({ left: direction * el.clientWidth * 0.85 })
  }

  const control = 'grid size-10 place-items-center rounded-full border border-slate-200 bg-white enabled:hover:border-blue-500 disabled:opacity-35 dark:border-slate-700 dark:bg-slate-900'
  return <nav aria-label="Категорії">
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-2xl font-bold tracking-tight">Категорії</h2>
      {!(edges.start && edges.end) && <div className="flex gap-2">
        <button className={control} disabled={edges.start} aria-label="Попередні категорії" onClick={() => move(-1)}><ChevronLeft size={20}/></button>
        <button className={control} disabled={edges.end} aria-label="Наступні категорії" onClick={() => move(1)}><ChevronRight size={20}/></button>
      </div>}
    </div>
    <div ref={rail} className="category-rail -mx-1 flex snap-x snap-mandatory scroll-px-1 gap-3 overflow-x-auto p-1 motion-safe:scroll-smooth">
      {categories.map(c => {
        const Icon = icons[c.slug] ?? Package
        return <Link key={c.id} to={'/catalog?categoryId=' + encodeURIComponent(c.id)} className="flex w-40 snap-start shrink-0 flex-col items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm font-medium hover:border-blue-500 dark:border-slate-800 dark:bg-slate-900">
          <Icon className="text-blue-700 dark:text-blue-300"/>{c.name}
        </Link>
      })}
    </div>
  </nav>
}
