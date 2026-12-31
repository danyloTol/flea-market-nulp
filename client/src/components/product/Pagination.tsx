interface Props {
  page: number
  totalPages: number
  changePage: (page: number) => void
  label: string
}

export default function Pagination({ page, totalPages, changePage, label }: Props) {
  if (totalPages <= 1) return null
  return (
    <nav aria-label={label} className="mt-6 flex flex-wrap items-center justify-center gap-4 text-sm">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => changePage(page - 1)}
        className="cursor-pointer rounded-xl border border-gray-200 bg-white px-4 py-2 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        Попередня
      </button>
      <span aria-live="polite" className="text-gray-500 dark:text-slate-400">
        Сторінка {page} з {totalPages}
      </span>
      <button
        type="button"
        disabled={page >= totalPages}
        onClick={() => changePage(page + 1)}
        className="cursor-pointer rounded-xl border border-gray-200 bg-white px-4 py-2 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        Наступна
      </button>
    </nav>
  )
}
