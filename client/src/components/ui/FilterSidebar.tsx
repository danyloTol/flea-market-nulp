import { useRef } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'
import { INITIAL_FILTERS, type FilterOption, type FilterState } from '../../types/filters'
import LocationPicker from './LocationPicker'

type Props = {
  filters: FilterState
  onChange: (next: FilterState) => void
  categories: FilterOption[]
  locations: FilterOption[]
  total?: number
}

const field = 'min-w-0 w-full rounded-xl bg-slate-100 px-3 py-2.5 dark:bg-slate-800'

function Fields({ filters, onChange, categories, locations, prefix }: Props & { prefix: string }) {
  const update = (patch: Partial<FilterState>) => onChange({ ...filters, ...patch })
  return <div className="space-y-5 text-sm">
    <fieldset>
      <legend className="mb-2 font-semibold">Категорія</legend>
      {categories.map(c => <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 hover:bg-blue-50 has-checked:bg-blue-50 has-checked:text-blue-800 dark:hover:bg-slate-800 dark:has-checked:bg-blue-950 dark:has-checked:text-blue-200">
        <input type="radio" name={prefix + 'category'} value={c.id} checked={filters.category === c.id}
          onChange={() => update({ category: c.id })} />{c.label}
      </label>)}
    </fieldset>
    <label className="block font-semibold">Стан
      <select className={field + ' mt-2 font-normal'} value={filters.condition} onChange={e => update({ condition: e.target.value })}>
        <option value="">Будь-який стан</option><option value="NEW">Новий</option><option value="USED">Вживаний</option>
      </select>
    </label>
    <div>
      <label className="mb-2 block font-semibold" htmlFor={prefix + 'location-select'}>Місце передачі</label>
      <LocationPicker id={prefix + 'location-select'} value={filters.location} options={locations} onChange={location => update({ location })} />
    </div>
    <fieldset>
      <legend className="mb-2 font-semibold">Ціна, грн</legend>
      <div className="flex gap-2">
        <input className={field} type="number" min="0" id={prefix + 'price-from'} aria-label="Ціна від" placeholder="Від" disabled={filters.onlyFree} value={filters.priceFrom} onChange={e => update({ priceFrom: e.target.value })} />
        <input className={field} type="number" min="0" id={prefix + 'price-to'} aria-label="Ціна до" placeholder="До" disabled={filters.onlyFree} value={filters.priceTo} onChange={e => update({ priceTo: e.target.value })} />
      </div>
      <label className="mt-3 flex items-center gap-2"><input type="checkbox" checked={filters.onlyFree}
        onChange={e => update({ onlyFree: e.target.checked, priceFrom: '', priceTo: '' })} />Тільки безкоштовні</label>
    </fieldset>
    <button className={field} onClick={() => onChange(INITIAL_FILTERS)}>Скинути фільтри</button>
  </div>
}

export function FilterSidebar(props: Props) {
  const drawer = useRef<HTMLDialogElement>(null)
  const title = <span className="flex items-center gap-2 font-semibold"><SlidersHorizontal size={18}/>Фільтри товарів</span>
  return <>
    <button onClick={() => drawer.current?.showModal()} className="rounded-xl border border-slate-300 p-3 lg:hidden dark:border-slate-700">{title}</button>
    <aside className="sticky top-24 hidden max-h-[calc(100dvh-7rem)] w-72 shrink-0 space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 lg:block dark:border-slate-800 dark:bg-slate-900">
      {title}<Fields {...props} prefix="" />
    </aside>
    <dialog aria-label="Фільтри товарів" ref={drawer} className="ml-auto h-dvh max-h-none w-96 max-w-full bg-white text-inherit backdrop:bg-black/50 dark:bg-slate-900">
      <div className="sticky top-0 flex items-center justify-between bg-inherit p-4">{title}<button aria-label="Закрити фільтри" onClick={() => drawer.current?.close()}><X/></button></div>
      <div className="px-4"><Fields {...props} prefix="mobile-" /></div>
      <div className="sticky bottom-0 bg-inherit p-4"><button className="w-full rounded-xl bg-blue-700 p-3 text-white" onClick={() => drawer.current?.close()}>Показати результати {props.total !== undefined && '(' + props.total + ')'}</button></div>
    </dialog>
  </>
}
