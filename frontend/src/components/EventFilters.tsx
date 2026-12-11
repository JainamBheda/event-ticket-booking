import { useState, type FormEvent } from 'react';
import { EVENT_CATEGORIES, type EventCategory } from '../api/types';
import { CATEGORY_STYLES } from '../lib/categories';
import { SearchIcon, SlidersIcon } from './icons';

/** Raw form values; empty strings mean "no filter". */
export interface FilterValues {
  name: string;
  venue: string;
  category: EventCategory | '';
  from: string;
  to: string;
  minPrice: string;
  maxPrice: string;
}

export const EMPTY_FILTERS: FilterValues = {
  name: '',
  venue: '',
  category: '',
  from: '',
  to: '',
  minPrice: '',
  maxPrice: '',
};

export function hasActiveFilters(values: FilterValues): boolean {
  return Object.values(values).some((value) => value.trim() !== '');
}

interface EventFiltersProps {
  values: FilterValues;
  onChange: (values: FilterValues) => void;
  onSearch: (values: FilterValues) => void;
  onClear: () => void;
}

/** Search box, advanced filters (venue, dates, price) and category chips. */
export function EventFilters({ values, onChange, onSearch, onClear }: EventFiltersProps) {
  const [showMore, setShowMore] = useState(false);
  const set = (field: keyof FilterValues) => (e: React.ChangeEvent<HTMLInputElement>) =>
    onChange({ ...values, [field]: e.target.value });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSearch(values);
  };

  const pickCategory = (category: EventCategory | '') => {
    const next = { ...values, category };
    onChange(next);
    onSearch(next);
  };

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="card p-3 sm:p-4" role="search">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-navy-400" />
            <label htmlFor="filter-name" className="sr-only">
              Search events
            </label>
            <input
              id="filter-name"
              className="input pl-10"
              placeholder="Search events by name..."
              value={values.name}
              onChange={set('name')}
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowMore((open) => !open)}
              aria-expanded={showMore}
              aria-controls="more-filters"
            >
              <SlidersIcon /> Filters
            </button>
            <button type="submit" className="btn-primary px-6">
              Search
            </button>
          </div>
        </div>

        <div
          id="more-filters"
          className={`grid-cols-2 gap-3 border-t border-cream-200 pt-4 md:grid-cols-5 ${showMore ? 'mt-4 grid' : 'hidden'}`}
        >
          <div className="col-span-2 md:col-span-1">
            <label htmlFor="filter-venue" className="label">
              Venue
            </label>
            <input id="filter-venue" className="input" placeholder="Any venue" value={values.venue} onChange={set('venue')} />
          </div>
          <div>
            <label htmlFor="filter-from" className="label">
              From
            </label>
            <input id="filter-from" type="date" className="input" value={values.from} onChange={set('from')} />
          </div>
          <div>
            <label htmlFor="filter-to" className="label">
              To
            </label>
            <input id="filter-to" type="date" className="input" value={values.to} onChange={set('to')} />
          </div>
          <div>
            <label htmlFor="filter-min" className="label">
              Min price
            </label>
            <input
              id="filter-min"
              type="number"
              min={0}
              className="input"
              placeholder="₹0"
              value={values.minPrice}
              onChange={set('minPrice')}
            />
          </div>
          <div>
            <label htmlFor="filter-max" className="label">
              Max price
            </label>
            <input
              id="filter-max"
              type="number"
              min={0}
              className="input"
              placeholder="Any"
              value={values.maxPrice}
              onChange={set('maxPrice')}
            />
          </div>
        </div>
      </form>

      <div className="flex flex-wrap items-center gap-2" aria-label="Categories">
        <CategoryChip active={values.category === ''} onClick={() => pickCategory('')}>
          All
        </CategoryChip>
        {EVENT_CATEGORIES.map((category) => (
          <CategoryChip
            key={category}
            active={values.category === category}
            onClick={() => pickCategory(category)}
          >
            <span aria-hidden="true">{CATEGORY_STYLES[category].emoji}</span> {CATEGORY_STYLES[category].label}
          </CategoryChip>
        ))}
        {hasActiveFilters(values) && (
          <button type="button" onClick={onClear} className="ml-auto text-sm font-semibold text-coral-700 hover:text-coral-600">
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}

function CategoryChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
        active
          ? 'bg-navy-900 text-cream-50 shadow'
          : 'bg-cream-50 text-navy-600 ring-1 ring-cream-300 hover:bg-cream-200 hover:text-navy-900'
      }`}
    >
      {children}
    </button>
  );
}
