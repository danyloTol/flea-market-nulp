export type CategoryId = string;
export type LocationId = string;

export interface FilterOption {
  id: string;
  label: string;
}

export interface FilterState {
  category: CategoryId;
  location: LocationId;
  priceFrom: string;
  priceTo: string;
  onlyFree: boolean;
}

export const INITIAL_FILTERS: FilterState = {
  category: 'all',
  location: 'all',
  priceFrom: '',
  priceTo: '',
  onlyFree: false,
};

export const NULP_LOCATION_OPTIONS: readonly FilterOption[] = [
  { id: 'Головний навчальний корпус (ГУК)', label: 'Головний навчальний корпус (ГУК)' },
  { id: '1-й навчальний корпус', label: '1-й навчальний корпус' },
  { id: '4-й навчальний корпус', label: '4-й навчальний корпус' },
  { id: '5-й навчальний корпус', label: '5-й навчальний корпус' },
  { id: '19-й навчальний корпус', label: '19-й навчальний корпус' },
  { id: 'Студмістечко', label: 'Студмістечко' },
  { id: 'Гуртожиток №1', label: 'Гуртожиток №1' },
  { id: 'Гуртожиток №3', label: 'Гуртожиток №3' },
  { id: 'Гуртожиток №8', label: 'Гуртожиток №8' },
  { id: 'Гуртожиток №11', label: 'Гуртожиток №11' },
];