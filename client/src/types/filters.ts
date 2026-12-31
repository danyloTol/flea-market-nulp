export interface FilterState {
  condition: string;
  category: string;
  location: string;
  priceFrom: string;
  priceTo: string;
  onlyFree: boolean;
}

export interface FilterOption {
  id: string;
  label: string;
  kind?: string;
}

export const INITIAL_FILTERS: FilterState = {
  condition: '',
  category: 'all',
  location: 'all',
  priceFrom: '',
  priceTo: '',
  onlyFree: false,
};
