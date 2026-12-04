'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionModal } from '@/components/ActionModal';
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
import {
  ACTION_STATUS_LABELS,
  DEFAULT_FILTERS,
  DEFAULT_SORT_BY,
} from '@/lib/constants';
import { fetchVehicles, updateVehicleAction } from '@/lib/inventoryClient';
import type {
  InventoryFilters,
  SortOption,
  UpdateActionPayload,
  Vehicle,
} from '@/types';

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
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(
    null,
  );
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<{
    vehicleLabel: string;
    actionLabel: string;
  } | null>(null);

  const triggerButtonRef = useRef<HTMLElement | null>(null);
  const wasModalOpenRef = useRef(false);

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

  const selectedVehicle = useMemo(
    () => vehicles.find((vehicle) => vehicle.id === selectedVehicleId) ?? null,
    [vehicles, selectedVehicleId],
  );

  useEffect(() => {
    if (wasModalOpenRef.current && !selectedVehicle) {
      triggerButtonRef.current?.focus();
    }
    wasModalOpenRef.current = Boolean(selectedVehicle);
  }, [selectedVehicle]);

  const handleSelectVehicleForAction = useCallback(
    (vehicle: Vehicle) => {
      triggerButtonRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setSelectedVehicleId(vehicle.id);
      setActionError(null);
      onSelectVehicleForAction?.(vehicle);
    },
    [onSelectVehicleForAction],
  );

  const handleCloseActionModal = useCallback(() => {
    if (isSubmittingAction) {
      return;
    }
    setSelectedVehicleId(null);
    setActionError(null);
  }, [isSubmittingAction]);

  const handleSubmitAction = useCallback(
    async (payload: UpdateActionPayload) => {
      if (!selectedVehicle || isSubmittingAction) {
        return;
      }

      setIsSubmittingAction(true);
      setActionError(null);

      try {
        const result = await updateVehicleAction(selectedVehicle.id, payload, {
          vehicle: selectedVehicle,
        });
        setVehicles((prev) =>
          prev.map((item) =>
            item.id === result.vehicle.id ? result.vehicle : item,
          ),
        );
        if (result.readOnlyFallback) {
          setReadOnlyFallback(true);
        }
        setSelectedVehicleId(null);
        setActionToast({
          vehicleLabel: `${result.vehicle.year} ${result.vehicle.make} ${result.vehicle.model}`,
          actionLabel: ACTION_STATUS_LABELS[payload.actionStatus],
        });
      } catch (err) {
        setActionError(
          err instanceof Error && err.message
            ? err.message
            : 'Unable to save action. Please try again.',
        );
      } finally {
        setIsSubmittingAction(false);
      }
    },
    [isSubmittingAction, selectedVehicle],
  );

  const hasError = Boolean(error);
  const isFiltered = kpi.filteredCount !== kpi.totalStock;

  return (
    <div className="space-y-space-lg">
      {!isLoading && !hasError && readOnlyFallback ? (
        <StatusBanner
          tone="warning"
          title="Read-Only Mode"
          message="The server store is currently read-only. Showing cached local inventory for this browser session."
        />
      ) : null}

      <div aria-live="polite" aria-atomic="true">
        {actionToast ? (
          <StatusBanner
            tone="success"
            title="Action Saved"
            message={`${actionToast.actionLabel} saved for ${actionToast.vehicleLabel}.`}
            actionSlot={
              <button
                type="button"
                onClick={() => setActionToast(null)}
                className="inline-flex min-h-11 items-center rounded-md border border-status-standard-border bg-surface-card px-space-md py-space-xs text-xs font-semibold text-status-standard hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
              >
                Dismiss
              </button>
            }
          />
        ) : null}
      </div>

      <section
        aria-label="Inventory summary metrics"
        className="grid grid-cols-1 gap-space-md sm:grid-cols-2 lg:grid-cols-4"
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
        onSelectVehicleForAction={handleSelectVehicleForAction}
      />

      <ActionModal
        vehicle={selectedVehicle}
        isOpen={Boolean(selectedVehicle)}
        isSubmitting={isSubmittingAction}
        error={actionError}
        onClose={handleCloseActionModal}
        onSubmit={handleSubmitAction}
      />
    </div>
  );
}
