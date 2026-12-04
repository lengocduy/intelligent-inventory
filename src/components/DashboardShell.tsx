'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { InventoryFilterBar } from '@/components/InventoryFilterBar';
import { InventoryList } from '@/components/InventoryList';
import { KpiSummaryCard } from '@/components/KpiSummaryCard';
import { StatusBanner } from '@/components/StatusBanner';
import {
  computeKpiSummary,
  filterVehicles,
  getAvailableMakes,
  getAvailableModels,
  sortVehicles,
} from '@/domain/inventoryRules';
import { DEFAULT_FILTERS, DEFAULT_SORT_BY } from '@/lib/constants';
import { fetchVehicles } from '@/lib/inventoryClient';
import type { InventoryFilters, SortOption, Vehicle } from '@/types';

export interface DashboardShellProps {
  onSelectVehicleForAction?: (vehicle: Vehicle) => void;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

/**
 * Orchestrates inventory data loading, pure domain filtering/sorting/KPIs, and all 5 UI states.
 */
export function DashboardShell({
  onSelectVehicleForAction,
}: DashboardShellProps) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [readOnlyFallback, setReadOnlyFallback] = useState(false);
  const [filters, setFilters] = useState<InventoryFilters>(DEFAULT_FILTERS);
  const [sortBy, setSortBy] = useState<SortOption>(DEFAULT_SORT_BY);

  useEffect(() => {
    let cancelled = false;
    fetchVehicles()
      .then((result) => {
        if (cancelled) {
          return;
        }
        setVehicles(result.items);
        setReadOnlyFallback(result.readOnlyFallback);
        setError(null);
      })
      .catch(() => {
        if (cancelled) {
          return;
        }
        setError(
          'We could not load dealership inventory right now. Please try again.',
        );
        setReadOnlyFallback(false);
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleRetry = useCallback(() => {
    setIsLoading(true);
    setError(null);
    fetchVehicles()
      .then((result) => {
        setVehicles(result.items);
        setReadOnlyFallback(result.readOnlyFallback);
        setError(null);
      })
      .catch(() => {
        setError(
          'We could not load dealership inventory right now. Please try again.',
        );
        setReadOnlyFallback(false);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, []);

  const makes = useMemo(() => getAvailableMakes(vehicles), [vehicles]);

  const models = useMemo(
    () => getAvailableModels(vehicles, filters.make),
    [vehicles, filters.make],
  );

  const filteredVehicles = useMemo(
    () => filterVehicles(vehicles, filters),
    [vehicles, filters],
  );

  const sortedVehicles = useMemo(
    () => sortVehicles(filteredVehicles, sortBy),
    [filteredVehicles, sortBy],
  );

  const kpi = useMemo(
    () => computeKpiSummary(vehicles, filteredVehicles),
    [vehicles, filteredVehicles],
  );

  const handleFilterChange = useCallback(
    (nextFilters: InventoryFilters) => {
      const validModels = getAvailableModels(vehicles, nextFilters.make);
      const normalizedModel =
        nextFilters.model !== '' && !validModels.includes(nextFilters.model)
          ? ''
          : nextFilters.model;

      setFilters({
        ...nextFilters,
        model: normalizedModel,
      });
    },
    [vehicles],
  );

  const handleResetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
    setSortBy(DEFAULT_SORT_BY);
  }, []);

  const handleToggleAgingOnly = useCallback(() => {
    setFilters((prev) => ({
      ...prev,
      agingOnly: !prev.agingOnly,
    }));
  }, []);

  const hasError = Boolean(error);
  const isFiltered = kpi.filteredCount !== kpi.totalStock;

  return (
    <div className="space-y-lg">
      {!isLoading && !hasError && readOnlyFallback ? (
        <StatusBanner
          tone="warning"
          title="Read-Only Mode"
          message="The server store is currently read-only. Showing cached local inventory for this browser session."
        />
      ) : null}

      <section
        aria-label="Inventory summary metrics"
        className="grid grid-cols-1 gap-md sm:grid-cols-2 lg:grid-cols-4"
      >
        <KpiSummaryCard
          label="Total Stock"
          value={kpi.filteredCount}
          sublabel={
            isFiltered
              ? `of ${kpi.totalStock} total vehicles`
              : 'All dealership vehicles'
          }
          isLoading={isLoading}
          hasError={hasError}
        />
        <KpiSummaryCard
          label="Aging Stock (>90d)"
          value={kpi.agingCount}
          sublabel={
            filters.agingOnly
              ? 'Showing aging stock only'
              : 'Click to isolate aging stock'
          }
          tone={kpi.agingCount > 0 ? 'warning' : 'default'}
          isActive={filters.agingOnly}
          onClick={handleToggleAgingOnly}
          isLoading={isLoading}
          hasError={hasError}
        />
        <KpiSummaryCard
          label="Avg Days in Inventory"
          value={`${kpi.averageDays}d`}
          sublabel="Across visible vehicles"
          isLoading={isLoading}
          hasError={hasError}
        />
        <KpiSummaryCard
          label="Aging Stock Value"
          value={formatCurrency(kpi.agingStockValue)}
          sublabel="Capital in >90d stock"
          tone={kpi.agingCount > 0 ? 'critical' : 'default'}
          isLoading={isLoading}
          hasError={hasError}
        />
      </section>

      <InventoryFilterBar
        makes={makes}
        models={models}
        filters={filters}
        sortBy={sortBy}
        disabled={isLoading || hasError}
        onFilterChange={handleFilterChange}
        onSortChange={setSortBy}
        onReset={handleResetFilters}
      />

      <div className="flex items-center justify-between">
        <p
          aria-live="polite"
          className="text-sm font-medium text-text-secondary"
        >
          {isLoading
            ? 'Loading dealership inventory…'
            : hasError
              ? 'Inventory unavailable'
              : `Showing ${sortedVehicles.length} of ${vehicles.length} vehicles`}
        </p>
      </div>

      <InventoryList
        vehicles={sortedVehicles}
        isLoading={isLoading}
        error={error}
        onRetry={handleRetry}
        onResetFilters={handleResetFilters}
        onSelectVehicleForAction={onSelectVehicleForAction}
      />
    </div>
  );
}
