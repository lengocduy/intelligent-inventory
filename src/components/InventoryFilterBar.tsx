import { AlertTriangle, RotateCcw } from 'lucide-react';
import {
  AGE_BRACKET_OPTIONS,
  DEFAULT_FILTERS,
  DEFAULT_SORT_BY,
  SORT_OPTIONS,
} from '@/lib/constants';
import type { AgeBracket, InventoryFilters, SortOption } from '@/types';

export interface InventoryFilterBarProps {
  makes: string[];
  models: string[];
  filters: InventoryFilters;
  sortBy: SortOption;
  disabled?: boolean;
  onFilterChange: (nextFilters: InventoryFilters) => void;
  onSortChange: (nextSort: SortOption) => void;
  onReset: () => void;
}

/**
 * Interactive filter and sort toolbar for dealership inventory (US-01, US-02, US-04).
 */
export function InventoryFilterBar({
  makes,
  models,
  filters,
  sortBy,
  disabled = false,
  onFilterChange,
  onSortChange,
  onReset,
}: InventoryFilterBarProps) {
  const hasActiveFilters =
    filters.make !== DEFAULT_FILTERS.make ||
    filters.model !== DEFAULT_FILTERS.model ||
    filters.ageBracket !== DEFAULT_FILTERS.ageBracket ||
    filters.agingOnly !== DEFAULT_FILTERS.agingOnly ||
    sortBy !== DEFAULT_SORT_BY;

  const selectBaseClass =
    'min-h-11 w-full rounded-md border border-border-strong bg-surface-card px-space-sm py-space-xs text-sm text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <section
      aria-label="Inventory filters and sorting"
      className="rounded-lg border border-border-subtle bg-surface-card p-space-md shadow-xs"
    >
      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
        <div>
          <label
            htmlFor="filter-make"
            className="mb-space-xs block text-xs font-medium text-text-secondary"
          >
            Make
          </label>
          <select
            id="filter-make"
            value={filters.make}
            disabled={disabled}
            onChange={(e) =>
              onFilterChange({
                ...filters,
                make: e.target.value,
              })
            }
            className={selectBaseClass}
          >
            <option value="">All Makes</option>
            {makes.map((make) => (
              <option key={make} value={make}>
                {make}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-model"
            className="mb-space-xs block text-xs font-medium text-text-secondary"
          >
            Model
          </label>
          <select
            id="filter-model"
            value={filters.model}
            disabled={disabled}
            onChange={(e) =>
              onFilterChange({
                ...filters,
                model: e.target.value,
              })
            }
            className={selectBaseClass}
          >
            <option value="">All Models</option>
            {models.map((model) => (
              <option key={model} value={model}>
                {model}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-age-bracket"
            className="mb-space-xs block text-xs font-medium text-text-secondary"
          >
            Age Bracket
          </label>
          <select
            id="filter-age-bracket"
            value={filters.ageBracket}
            disabled={disabled}
            onChange={(e) =>
              onFilterChange({
                ...filters,
                ageBracket: e.target.value as AgeBracket,
              })
            }
            className={selectBaseClass}
          >
            {AGE_BRACKET_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="sort-by"
            className="mb-space-xs block text-xs font-medium text-text-secondary"
          >
            Sort By
          </label>
          <select
            id="sort-by"
            value={sortBy}
            disabled={disabled}
            onChange={(e) => onSortChange(e.target.value as SortOption)}
            className={selectBaseClass}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <button
            type="button"
            disabled={disabled}
            aria-pressed={filters.agingOnly}
            onClick={() =>
              onFilterChange({
                ...filters,
                agingOnly: !filters.agingOnly,
              })
            }
            className={`inline-flex min-h-11 w-full items-center justify-center gap-space-xs rounded-md border px-space-sm py-space-xs text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-50 ${
              filters.agingOnly
                ? 'border-status-aging-border bg-status-aging-bg text-status-aging'
                : 'border-border-strong bg-surface-card text-text-primary hover:bg-surface-subtle'
            }`}
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Aging Stock Only (&gt;90d)</span>
          </button>
        </div>

        <div>
          <button
            type="button"
            disabled={disabled || !hasActiveFilters}
            onClick={onReset}
            className="inline-flex min-h-11 w-full items-center justify-center gap-space-xs rounded-md border border-border-strong bg-surface-card px-space-sm py-space-xs text-sm font-medium text-text-secondary transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Reset Filters</span>
          </button>
        </div>
      </div>
    </section>
  );
}
