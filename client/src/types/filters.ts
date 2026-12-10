export type CategoryId =
  | 'all'
  | 'books'
  | 'electronics'
  | 'dorm'
  | 'clothes'
  | 'sport';

export type LocationId =
  | 'all'
  | 'guk'
  | 'corpus-1'
  | 'corpus-4'
  | 'corpus-5'
  | 'corpus-19'
  | 'studmistechko'
  | 'dorm-1'
  | 'dorm-3'
  | 'dorm-8'
  | 'dorm-11';

export type ListingLocation = Exclude<LocationId, 'all'>;

interface SelectOption<T extends string> {
  value: T;
  label: string;
}

export const LOCATIONS: readonly SelectOption<ListingLocation>[] = [
  { value: 'guk', label: 'Головний навчальний корпус (ГУК)' },
  { value: 'corpus-1', label: '1-й навчальний корпус' },
  { value: 'corpus-4', label: '4-й навчальний корпус' },
  { value: 'corpus-5', label: '5-й навчальний корпус' },
  { value: 'corpus-19', label: '19-й навчальний корпус' },
  { value: 'studmistechko', label: 'Студмістечко (загальне)' },
  { value: 'dorm-1', label: 'Гуртожиток №1' },
  { value: 'dorm-3', label: 'Гуртожиток №3' },
  { value: 'dorm-8', label: 'Гуртожиток №8' },
  { value: 'dorm-11', label: 'Гуртожиток №11' },
];

export interface FilterState {
  category: string;
  location: string;
  priceFrom: string;
  priceTo: string;
  onlyFree: boolean;
}

export interface FilterOption {
  id: string;
  label: string;
}

export const INITIAL_FILTERS: FilterState = {
  category: 'all',
  location: 'all',
  priceFrom: '',
  priceTo: '',
  onlyFree: false,
};
