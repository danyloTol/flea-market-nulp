import type { Product } from '../../api/products'
import { useFavorites } from '../../hooks/useFavorites'
import ListingCard from './ListingCard'

export default function ListingGrid({ products }: { products: Product[] }) {
  const favorites = useFavorites()
  return <ListingCollection products={products} favorites={favorites}/>
}

export function ListingCollection({ products, favorites }: { products: Product[]; favorites: ReturnType<typeof useFavorites> }) {
  return <>
    {favorites.error && <p role="alert">{favorites.error} {favorites.reload &&
      <button className="underline" onClick={favorites.reload}>Повторити</button>}</p>}
    <div className="grid gap-3 min-[360px]:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
      {products.map(product => <ListingCard key={product.id} product={product}
        isFav={favorites.has(product.id)} disabled={favorites.disabled(product.id)}
        onToggle={() => void favorites.toggle(product.id)} />)}
    </div>
  </>
}
