'use client';

import { useSyncExternalStore } from 'react';
import { ClipboardList, RotateCcw } from 'lucide-react';
import { AgingBadge } from '@/components/AgingBadge';
import { StatusBanner } from '@/components/StatusBanner';
import { classifyAging } from '@/domain/inventoryRules';
import { ACTION_STATUS_LABELS } from '@/lib/constants';
import type { AgingTier, Vehicle } from '@/types';

export interface InventoryListProps {
  vehicles: Vehicle[];
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
  onResetFilters: () => void;
  onSelectVehicleForAction?: (vehicle: Vehicle) => void;
}

const DESKTOP_MEDIA_QUERY = '(min-width: 1024px)';

const ROW_TINT_CLASSES: Record<AgingTier, string> = {
  standard: 'bg-surface-card',
  aging: 'bg-surface-aging-row',
  critical: 'bg-surface-critical-row',
};

function subscribeToDesktopMedia(callback: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mediaQuery = window.matchMedia(DESKTOP_MEDIA_QUERY);
  mediaQuery.addEventListener('change', callback);
  return () => mediaQuery.removeEventListener('change', callback);
}

function getDesktopSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
}

function getDesktopServerSnapshot(): boolean {
  return true;
}

function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribeToDesktopMedia,
    getDesktopSnapshot,
    getDesktopServerSnapshot,
  );
}

function formatPrice(price: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(price);
}

function formatActionTimestamp(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return isoTimestamp;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(parsed);
}

function ActionStatusCell({ vehicle }: { vehicle: Vehicle }) {
  if (!vehicle.currentAction) {
    return (
      <span className="text-xs text-text-muted">No action logged</span>
    );
  }

  const label = ACTION_STATUS_LABELS[vehicle.currentAction.status];
  const formattedDate = formatActionTimestamp(vehicle.currentAction.updatedAt);

  return (
    <div className="space-y-space-xs">
      <div className="flex flex-wrap items-center gap-space-xs">
        <span className="inline-flex items-center rounded-sm border border-status-action-logged-border bg-status-action-logged-bg px-space-sm py-space-xs text-xs font-semibold text-status-action-logged">
          {label}
        </span>
        <span className="text-xs text-text-muted">{formattedDate}</span>
      </div>
      {vehicle.currentAction.note ? (
        <p className="line-clamp-2 text-xs text-text-secondary">
          {vehicle.currentAction.note}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Renders the inventory list in Loading, Error, Empty, or Populated state (desktop table or tablet/mobile cards).
 */
export function InventoryList({
  vehicles,
  isLoading,
  error,
  onRetry,
  onResetFilters,
  onSelectVehicleForAction,
}: InventoryListProps) {
  const isDesktop = useIsDesktop();

  if (isLoading) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading inventory"
        className="space-y-space-sm rounded-lg border border-border-subtle bg-surface-card p-space-md shadow-xs"
      >
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            data-testid="inventory-skeleton-row"
            className="flex h-14 animate-pulse items-center justify-between gap-space-md rounded-md border border-border-subtle bg-surface-subtle/60 px-space-md"
          >
            <div className="h-4 w-48 rounded-sm bg-surface-subtle" />
            <div className="h-4 w-24 rounded-sm bg-surface-subtle" />
            <div className="h-4 w-28 rounded-sm bg-surface-subtle" />
            <div className="h-8 w-28 rounded-sm bg-surface-subtle" />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <StatusBanner
        tone="error"
        title="Unable to load vehicle inventory"
        message={error}
        actionSlot={
          onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-11 items-center gap-space-xs rounded-md border border-status-error-border bg-surface-card px-space-md py-space-sm text-sm font-medium text-status-error hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Retry</span>
            </button>
          ) : null
        }
      />
    );
  }

  if (vehicles.length === 0) {
    return (
      <div className="flex w-full flex-col items-center justify-center rounded-lg border border-border-subtle bg-surface-card px-space-md py-space-xl text-center shadow-xs">
        <ClipboardList
          className="h-10 w-10 text-text-muted"
          aria-hidden="true"
        />
        <h2 className="mt-space-sm font-heading text-lg font-semibold text-text-primary">
          No vehicles match your filters
        </h2>
        <p className="mt-space-xs max-w-lg text-sm text-text-secondary">
          Try clearing one or more filters to view all available dealership stock.
        </p>
        <button
          type="button"
          onClick={onResetFilters}
          className="mt-space-md inline-flex min-h-11 items-center gap-space-xs rounded-md border border-border-strong bg-surface-card px-space-md py-space-sm text-sm font-medium text-text-primary hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Reset All Filters</span>
        </button>
      </div>
    );
  }

  if (!isDesktop) {
    return (
      <ul aria-label="Vehicle inventory" className="space-y-space-md">
        {vehicles.map((vehicle) => {
          const tier = classifyAging(vehicle.daysInInventory);
          const actionLabel = vehicle.currentAction
            ? 'Update Action'
            : 'Log Action';

          return (
            <li
              key={vehicle.id}
              className={`rounded-lg border border-border-subtle p-space-md shadow-xs ${ROW_TINT_CLASSES[tier]}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-space-sm">
                <div>
                  <h3 className="font-heading text-base font-semibold text-text-primary">
                    {vehicle.year} {vehicle.make} {vehicle.model}
                  </h3>
                  <p className="mt-space-xs font-mono text-xs text-text-muted">
                    VIN {vehicle.vin} · Stock #{vehicle.stockNumber}
                  </p>
                </div>
                <AgingBadge daysInInventory={vehicle.daysInInventory} />
              </div>

              <div className="mt-space-md grid grid-cols-2 gap-space-sm border-y border-border-subtle py-space-sm">
                <div>
                  <p className="text-xs text-text-muted">Price</p>
                  <p className="font-mono text-sm font-semibold text-text-primary">
                    {formatPrice(vehicle.price)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-text-muted">Days in Inventory</p>
                  <p className="font-mono text-sm font-semibold text-text-primary">
                    {vehicle.daysInInventory} days
                  </p>
                </div>
              </div>

              <div className="mt-space-md flex flex-col gap-space-sm sm:flex-row sm:items-center sm:justify-between">
                <ActionStatusCell vehicle={vehicle} />
                <button
                  type="button"
                  onClick={() => onSelectVehicleForAction?.(vehicle)}
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md border border-border-strong bg-surface-card px-space-md py-space-sm text-sm font-medium text-text-primary hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                >
                  {actionLabel}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border-subtle bg-surface-card shadow-xs">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-semibold tracking-wide text-text-secondary uppercase">
          <tr>
            <th scope="col" className="px-space-md py-space-sm">
              Vehicle &amp; VIN
            </th>
            <th scope="col" className="px-space-md py-space-sm">
              Price
            </th>
            <th scope="col" className="px-space-md py-space-sm">
              Days in Inventory
            </th>
            <th scope="col" className="px-space-md py-space-sm">
              Action Status
            </th>
            <th scope="col" className="px-space-md py-space-sm text-right">
              Operations
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {vehicles.map((vehicle) => {
            const tier = classifyAging(vehicle.daysInInventory);
            const actionLabel = vehicle.currentAction
              ? 'Update Action'
              : 'Log Action';

            return (
              <tr key={vehicle.id} className={ROW_TINT_CLASSES[tier]}>
                <td className="px-space-md py-space-md align-top">
                  <div className="font-heading font-semibold text-text-primary">
                    {vehicle.year} {vehicle.make} {vehicle.model}
                  </div>
                  <div className="mt-space-xs font-mono text-xs text-text-muted">
                    {vehicle.vin} · #{vehicle.stockNumber}
                  </div>
                </td>
                <td className="px-space-md py-space-md align-top font-mono font-medium text-text-primary whitespace-nowrap">
                  {formatPrice(vehicle.price)}
                </td>
                <td className="px-space-md py-space-md align-top">
                  <div className="flex flex-wrap items-center gap-space-sm">
                    <span className="font-mono font-semibold text-text-primary">
                      {vehicle.daysInInventory}d
                    </span>
                    <AgingBadge daysInInventory={vehicle.daysInInventory} />
                  </div>
                </td>
                <td className="px-space-md py-space-md align-top">
                  <ActionStatusCell vehicle={vehicle} />
                </td>
                <td className="px-space-md py-space-md text-right align-top">
                  <button
                    type="button"
                    onClick={() => onSelectVehicleForAction?.(vehicle)}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-border-strong bg-surface-card px-space-md py-space-xs text-sm font-medium text-text-primary whitespace-nowrap hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                  >
                    {actionLabel}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
