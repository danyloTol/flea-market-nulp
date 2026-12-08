import React, { useState } from 'react';
import {
  SlidersHorizontal,
  RotateCcw,
  MapPin,
  Tag,
  Banknote,
  ChevronDown,
  X,
} from 'lucide-react';
import {
  INITIAL_FILTERS,
  type FilterState,
  type FilterOption,
} from '../../types/filters';

const CATEGORIES: FilterOption[] = [
  { id: 'all', label: 'Усі категорії' },
  { id: 'books', label: 'Книги та конспекти' },
  { id: 'electronics', label: 'Техніка та гаджети' },
  { id: 'dorm', label: 'Для гуртожитку та побуту' },
  { id: 'clothes', label: 'Одяг та взуття' },
  { id: 'sport', label: 'Спорт та відпочинок' },
];

const NULP_LOCATIONS: FilterOption[] = [
  { id: 'all', label: 'Будь-який корпус або гуртожиток' },
  { id: 'guk', label: 'Головний корпус (ГУК)' },
  { id: 'corpus-1', label: '1-й навчальний корпус' },
  { id: 'corpus-4', label: '4-й навчальний корпус' },
  { id: 'corpus-5', label: '5-й навчальний корпус' },
  { id: 'corpus-19', label: '19-й навчальний корпус' },
  { id: 'studmistechko', label: 'Студмістечко' },
  { id: 'dorm-1', label: 'Гуртожиток №1' },
  { id: 'dorm-3', label: 'Гуртожиток №3' },
  { id: 'dorm-8', label: 'Гуртожиток №8' },
  { id: 'dorm-11', label: 'Гуртожиток №11' },
];

interface FilterSidebarProps {
  filters?: FilterState;
  categories?: FilterOption[];
  locations?: FilterOption[];
  onChange?: (filters: FilterState) => void;
  onReset?: () => void;
}

export const FilterSidebar: React.FC<FilterSidebarProps> = ({
  filters: externalFilters,
  categories = CATEGORIES,
  locations = NULP_LOCATIONS,
  onChange,
  onReset,
}) => {
  const [internalFilters, setInternalFilters] =
    useState<FilterState>(INITIAL_FILTERS);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const currentFilters = externalFilters ?? internalFilters;

  const updateFilters = (updated: Partial<FilterState>) => {
    const nextState: FilterState = { ...currentFilters, ...updated };
    if (!externalFilters) {
      setInternalFilters(nextState);
    }
    onChange?.(nextState);
  };

  const handleCategoryChange = (categoryId: string) => {
    updateFilters({ category: categoryId });
  };

  const handleLocationChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    updateFilters({ location: e.target.value });
  };

  const handlePriceChange = (field: 'priceFrom' | 'priceTo', value: string) => {
    if (value !== '' && !/^\d+$/.test(value)) return;
    updateFilters({ [field]: value });
  };

  const handleOnlyFreeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const checked = e.target.checked;
    updateFilters({
      onlyFree: checked,
      priceFrom: checked ? '' : currentFilters.priceFrom,
      priceTo: checked ? '' : currentFilters.priceTo,
    });
  };

  const handleReset = () => {
    if (!externalFilters) {
      setInternalFilters(INITIAL_FILTERS);
    }
    onReset?.();
    onChange?.(INITIAL_FILTERS);
  };

  const hasActiveFilters =
    currentFilters.category !== INITIAL_FILTERS.category ||
    currentFilters.location !== INITIAL_FILTERS.location ||
    currentFilters.priceFrom !== '' ||
    currentFilters.priceTo !== '' ||
    currentFilters.onlyFree;

  return (
    <aside className="w-full lg:w-72 shrink-0">
      {/* Кнопка відкриття фільтрів на мобільних пристроях */}
      <div className="lg:hidden mb-3">
        <button
          type="button"
          onClick={() => setIsMobileOpen((prev) => !prev)}
          className="w-full flex items-center justify-between px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-800 shadow-xs hover:bg-slate-50 transition-colors dark:bg-slate-900 dark:border-slate-800 dark:text-slate-100 dark:hover:bg-slate-800"
        >
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            Фільтри товарів
            {hasActiveFilters && (
              <span className="inline-block w-2 h-2 rounded-full bg-blue-600 dark:bg-blue-400" />
            )}
          </span>
          {isMobileOpen ? (
            <X className="w-4 h-4 text-slate-500 dark:text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 dark:text-slate-400" />
          )}
        </button>
      </div>

      {/* Основна картка бічної панелі */}
      <div
        className={`${
          isMobileOpen ? 'block' : 'hidden'
        } lg:block bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-6 dark:bg-slate-900 dark:border-slate-800`}
      >
        {/* Заголовок панелі */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-slate-900 font-semibold dark:text-slate-100">
            <SlidersHorizontal className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2>Фільтри</h2>
          </div>
          {hasActiveFilters && (
            <span className="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full dark:text-blue-300 dark:bg-blue-950/70">
              Активні
            </span>
          )}
        </div>

        {/* 1. Категорії (радіокнопки) */}
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
            <Tag className="w-4 h-4 text-slate-400 dark:text-slate-500" />
            <span>Категорія</span>
          </div>

          <div className="space-y-2" role="radiogroup" aria-label="Категорія товару">
            {categories.map((category) => {
              const isSelected = currentFilters.category === category.id;
              return (
                <label
                  key={category.id}
                  className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg cursor-pointer text-sm transition-colors ${
                    isSelected
                      ? 'bg-blue-50 text-blue-700 font-medium dark:bg-blue-950/60 dark:text-blue-300'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                  }`}
                >
                  <input
                    type="radio"
                    name="category"
                    value={category.id}
                    checked={isSelected}
                    onChange={() => handleCategoryChange(category.id)}
                    className="w-4 h-4 text-blue-600 border-slate-300 focus:ring-blue-500 accent-blue-600 cursor-pointer dark:border-slate-600"
                  />
                  <span>{category.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        <hr className="border-slate-100 dark:border-slate-800" />

        {/* 2. Випадаючий список корпусу / гуртожитку */}
        <div className="space-y-2.5">
          <label
            htmlFor="location-select"
            className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200"
          >
            <MapPin className="w-4 h-4 text-slate-400 dark:text-slate-500" />
            <span>Корпус або гуртожиток</span>
          </label>

          <div className="relative">
            <select
              id="location-select"
              value={currentFilters.location}
              onChange={handleLocationChange}
              className="w-full appearance-none bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-xl pl-3 pr-9 py-2.5 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all cursor-pointer dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100 dark:focus:bg-slate-800"
            >
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.label}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 dark:text-slate-500" />
          </div>
        </div>

        <hr className="border-slate-100 dark:border-slate-800" />

        {/* 3. Діапазон цін + чекбокс «Тільки безкоштовні» */}
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
            <Banknote className="w-4 h-4 text-slate-400 dark:text-slate-500" />
            <span>Ціна (грн)</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="price-from" className="sr-only">
                Ціна від
              </label>
              <input
                id="price-from"
                type="text"
                inputMode="numeric"
                placeholder="Від"
                disabled={currentFilters.onlyFree}
                value={currentFilters.priceFrom}
                onChange={(e) => handlePriceChange('priceFrom', e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 text-sm rounded-xl px-3 py-2 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
              />
            </div>

            <div>
              <label htmlFor="price-to" className="sr-only">
                Ціна до
              </label>
              <input
                id="price-to"
                type="text"
                inputMode="numeric"
                placeholder="До"
                disabled={currentFilters.onlyFree}
                value={currentFilters.priceTo}
                onChange={(e) => handlePriceChange('priceTo', e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 text-sm rounded-xl px-3 py-2 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none group">
            <input
              type="checkbox"
              checked={currentFilters.onlyFree}
              onChange={handleOnlyFreeChange}
              className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 accent-blue-600 cursor-pointer dark:border-slate-600"
            />
            <span className="text-sm text-slate-700 group-hover:text-slate-900 transition-colors dark:text-slate-300 dark:group-hover:text-slate-100">
              Тільки безкоштовні
            </span>
          </label>
        </div>

        {/* 4. Кнопка «Скинути фільтри» */}
        <div className="pt-2">
          <button
            type="button"
            onClick={handleReset}
            disabled={!hasActiveFilters}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 hover:text-slate-900 active:scale-[0.99] disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-slate-100"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Скинути фільтри</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
