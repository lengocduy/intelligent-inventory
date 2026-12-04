import {
  ACTION_STATUS_LABELS,
  AGING_THRESHOLD_DAYS,
  CRITICAL_AGING_THRESHOLD_DAYS,
  DEFAULT_SORT_BY,
} from '@/lib/constants';
import type {
  AgingTier,
  InventoryFilters,
  KpiSummary,
  SortOption,
  Vehicle,
} from '@/types';

/**
 * Classifies a vehicle's age in inventory into a three-tier urgency bucket.
 * Boundary invariant (BR-01, BR-02, AC-02.2): <= 90 is 'standard', 91-120 is 'aging', > 120 is 'critical'.
 */
export function classifyAging(daysInInventory: number): AgingTier {
  if (daysInInventory > CRITICAL_AGING_THRESHOLD_DAYS) {
    return 'critical';
  }
  if (daysInInventory > AGING_THRESHOLD_DAYS) {
    return 'aging';
  }
  return 'standard';
}

/**
 * Returns true if the vehicle is strictly past the 90-day aging threshold.
 */
export function isAgingVehicle(daysInInventory: number): boolean {
  return daysInInventory > AGING_THRESHOLD_DAYS;
}

/**
 * Extracts a sorted, deduplicated list of vehicle makes.
 */
export function getAvailableMakes(vehicles: readonly Vehicle[]): string[] {
  const makes = new Set<string>();
  for (const vehicle of vehicles) {
    if (vehicle.make) {
      makes.add(vehicle.make);
    }
  }
  return Array.from(makes).sort((a, b) => a.localeCompare(b));
}

/**
 * Computes cascading model options for the selected make (BR-05).
 * When no make is selected (empty string or 'all'), returns all unique models.
 */
export function getAvailableModels(
  vehicles: readonly Vehicle[],
  selectedMake?: string,
): string[] {
  const normalizedMake = selectedMake?.trim() ?? '';
  const filterByMake = normalizedMake !== '' && normalizedMake !== 'all';

  const models = new Set<string>();
  for (const vehicle of vehicles) {
    if (filterByMake && vehicle.make !== normalizedMake) {
      continue;
    }
    if (vehicle.model) {
      models.add(vehicle.model);
    }
  }
  return Array.from(models).sort((a, b) => a.localeCompare(b));
}

/**
 * Filters vehicles using logical AND across Make, Model, Age bracket, and agingOnly (BR-04).
 */
export function filterVehicles(
  vehicles: readonly Vehicle[],
  filters: InventoryFilters,
): Vehicle[] {
  const makeFilter = filters.make.trim();
  const modelFilter = filters.model.trim();

  return vehicles.filter((vehicle) => {
    if (makeFilter !== '' && makeFilter !== 'all' && vehicle.make !== makeFilter) {
      return false;
    }
    if (modelFilter !== '' && modelFilter !== 'all' && vehicle.model !== modelFilter) {
      return false;
    }
    if (
      filters.ageBracket !== 'all' &&
      classifyAging(vehicle.daysInInventory) !== filters.ageBracket
    ) {
      return false;
    }
    if (filters.agingOnly && !isAgingVehicle(vehicle.daysInInventory)) {
      return false;
    }
    return true;
  });
}

function compareByActionStatus(a: Vehicle, b: Vehicle): number {
  const aStatus = a.currentAction?.status;
  const bStatus = b.currentAction?.status;

  if (!aStatus && !bStatus) {
    return b.daysInInventory - a.daysInInventory;
  }
  if (!aStatus) {
    return -1;
  }
  if (!bStatus) {
    return 1;
  }

  const labelDiff = ACTION_STATUS_LABELS[aStatus].localeCompare(
    ACTION_STATUS_LABELS[bStatus],
  );
  if (labelDiff !== 0) {
    return labelDiff;
  }
  return b.daysInInventory - a.daysInInventory;
}

/**
 * Returns a new sorted array of vehicles without mutating the input (US-04).
 */
export function sortVehicles(
  vehicles: readonly Vehicle[],
  sortBy: SortOption = DEFAULT_SORT_BY,
): Vehicle[] {
  const copy = [...vehicles];

  copy.sort((a, b) => {
    switch (sortBy) {
      case 'days_asc':
        return a.daysInInventory - b.daysInInventory || b.price - a.price;
      case 'price_desc':
        return b.price - a.price || b.daysInInventory - a.daysInInventory;
      case 'price_asc':
        return a.price - b.price || b.daysInInventory - a.daysInInventory;
      case 'action_status':
        return compareByActionStatus(a, b);
      case 'days_desc':
      default:
        return b.daysInInventory - a.daysInInventory || b.price - a.price;
    }
  });

  return copy;
}

/**
 * Computes KPI summary metrics for the current filtered slice alongside total dealership stock.
 * Safe against empty arrays and non-finite numbers (never returns NaN).
 */
export function computeKpiSummary(
  allVehicles: readonly Vehicle[],
  filteredVehicles: readonly Vehicle[],
): KpiSummary {
  const totalStock = allVehicles.length;
  const filteredCount = filteredVehicles.length;

  if (filteredCount === 0) {
    return {
      totalStock,
      filteredCount: 0,
      agingCount: 0,
      averageDays: 0,
      agingStockValue: 0,
    };
  }

  let totalDays = 0;
  let agingCount = 0;
  let agingStockValue = 0;

  for (const vehicle of filteredVehicles) {
    const days = Number.isFinite(vehicle.daysInInventory)
      ? vehicle.daysInInventory
      : 0;
    const price = Number.isFinite(vehicle.price) ? vehicle.price : 0;

    totalDays += days;
    if (isAgingVehicle(days)) {
      agingCount += 1;
      agingStockValue += price;
    }
  }

  const averageDays = Math.round((totalDays / filteredCount) * 10) / 10;

  return {
    totalStock,
    filteredCount,
    agingCount,
    averageDays,
    agingStockValue,
  };
}
