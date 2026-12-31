import { useState } from 'react'
import type { FilterOption } from '../../types/filters'

const groups = { campus: 'Навчальні корпуси', dorm: 'Гуртожитки', other: 'Інші локації', legacy: 'Попередні локації' }
const style = 'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'

export default function LocationPicker({ id, options, value, onChange }: {
  id: string; options: FilterOption[]; value: string; onChange: (value: string) => void
}) {
  const [query, setQuery] = useState('')
  const matches = options.filter(o => o.kind && o.label.toLowerCase().includes(query.trim().toLowerCase()))
  const all = options.find(o => o.id === 'all')
  return <div className="space-y-2">
    <input className={style} type="search" aria-label="Пошук локації" placeholder="Назва або номер…" value={query}
      onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} onChange={e => setQuery(e.target.value)} />
    <select id={id} className={style} value={value} onChange={e => { onChange(e.target.value); setQuery('') }}>
      <option value={all?.id ?? ''}>{all?.label ?? 'Оберіть локацію'}</option>
      {value && value !== 'all' && !matches.some(o => o.id === value) && <option value={value}>{value}</option>}
      {Object.entries(groups).map(([kind, label]) => {
        const items = matches.filter(o => o.kind === kind)
        return items.length > 0 && <optgroup key={kind} label={label}>
          {items.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
        </optgroup>
      })}
    </select>
    {query && <p role="status" className="text-xs">Знайдено локацій: {matches.length}</p>}
  </div>
}
