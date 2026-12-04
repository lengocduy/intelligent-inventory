import { describe, expect, it } from 'vitest';
import {
  classifyAging,
  computeKpiSummary,
  filterVehicles,
  getAvailableMakes,
  getAvailableModels,
  isAgingVehicle,
  sortVehicles,
} from '@/domain/inventoryRules';
import { DEFAULT_FILTERS } from '@/lib/constants';
import type { InventoryFilters, Vehicle } from '@/types';

function makeVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  return {
    id: 'veh-1',
    vin: '1FTFW1E84MFA00001',
    stockNumber: 'STK-1001',
    make: 'Ford',
    model: 'F-150',
    year: 2024,
    price: 45000,
    arrivedAt: '2026-08-01',
    daysInInventory: 45,
    currentAction: null,
    actionHistory: [],
    ...overrides,
  };
}

const SAMPLE_FLEET: Vehicle[] = [
  makeVehicle({
    id: 'v1',
    stockNumber: 'STK-101',
    make: 'Ford',
    model: 'F-150',
    price: 52000,
    daysInInventory: 90, // Exact boundary: standard (AC-02.2)
    currentAction: null,
  }),
  makeVehicle({
    id: 'v2',
    stockNumber: 'STK-102',
    make: 'Ford',
    model: 'Explorer',
    price: 41000,
    daysInInventory: 91, // Exact boundary: aging (AC-02.1)
    currentAction: {
      status: 'PRICE_REDUCTION_PLANNED',
      note: 'Drop by $1,500',
      updatedAt: '2026-12-01T10:00:00Z',
    },
  }),
  makeVehicle({
    id: 'v3',
    stockNumber: 'STK-103',
    make: 'Ford',
    model: 'Mustang',
    price: 38000,
    daysInInventory: 121, // Exact boundary: critical
    currentAction: null,
  }),
  makeVehicle({
    id: 'v4',
    stockNumber: 'STK-104',
    make: 'Toyota',
    model: 'Camry',
    price: 29000,
    daysInInventory: 120, // Exact boundary: aging (not critical)
    currentAction: {
      status: 'AUCTION_SCHEDULED',
      updatedAt: '2026-12-02T14:30:00Z',
    },
  }),
  makeVehicle({
    id: 'v5',
    stockNumber: 'STK-105',
    make: 'Toyota',
    model: 'RAV4',
    price: 34000,
    daysInInventory: 30,
    currentAction: null,
  }),
];

describe('classifyAging & isAgingVehicle', () => {
  it('classifies <= 90 days as standard including exact 90-day boundary (AC-02.2)', () => {
    expect(classifyAging(0)).toBe('standard');
    expect(classifyAging(45)).toBe('standard');
    expect(classifyAging(90)).toBe('standard');
    expect(isAgingVehicle(90)).toBe(false);
  });

  it('classifies 91 to 120 days as aging including exact 91 and 120 boundaries (AC-02.1)', () => {
    expect(classifyAging(91)).toBe('aging');
    expect(classifyAging(105)).toBe('aging');
    expect(classifyAging(120)).toBe('aging');
    expect(isAgingVehicle(91)).toBe(true);
    expect(isAgingVehicle(120)).toBe(true);
  });

  it('classifies > 120 days as critical including exact 121 boundary (ADR-03)', () => {
    expect(classifyAging(121)).toBe('critical');
    expect(classifyAging(180)).toBe('critical');
    expect(isAgingVehicle(121)).toBe(true);
  });
});

describe('getAvailableMakes & getAvailableModels (BR-05)', () => {
  it('returns unique sorted makes', () => {
    expect(getAvailableMakes(SAMPLE_FLEET)).toEqual(['Ford', 'Toyota']);
  });

  it('returns all unique sorted models when no make is selected', () => {
    expect(getAvailableModels(SAMPLE_FLEET)).toEqual([
      'Camry',
      'Explorer',
      'F-150',
      'Mustang',
      'RAV4',
    ]);
    expect(getAvailableModels(SAMPLE_FLEET, '')).toEqual([
      'Camry',
      'Explorer',
      'F-150',
      'Mustang',
      'RAV4',
    ]);
    expect(getAvailableModels(SAMPLE_FLEET, 'all')).toEqual([
      'Camry',
      'Explorer',
      'F-150',
      'Mustang',
      'RAV4',
    ]);
  });

  it('narrows models to the selected make for cascading selection', () => {
    expect(getAvailableModels(SAMPLE_FLEET, 'Ford')).toEqual([
      'Explorer',
      'F-150',
      'Mustang',
    ]);
    expect(getAvailableModels(SAMPLE_FLEET, 'Toyota')).toEqual([
      'Camry',
      'RAV4',
    ]);
    expect(getAvailableModels(SAMPLE_FLEET, 'Honda')).toEqual([]);
  });
});

describe('filterVehicles (BR-04)', () => {
  it('returns all vehicles when default filters are active', () => {
    expect(filterVehicles(SAMPLE_FLEET, DEFAULT_FILTERS)).toHaveLength(
      SAMPLE_FLEET.length,
    );
  });

  it('combines Make and agingOnly with logical AND (AC-01.2)', () => {
    const filters: InventoryFilters = {
      ...DEFAULT_FILTERS,
      make: 'Ford',
      agingOnly: true,
    };
    const result = filterVehicles(SAMPLE_FLEET, filters);
    expect(result.map((v) => v.id)).toEqual(['v2', 'v3']);
  });

  it('filters by exact ageBracket tiers', () => {
    expect(
      filterVehicles(SAMPLE_FLEET, {
        ...DEFAULT_FILTERS,
        ageBracket: 'standard',
      }).map((v) => v.id),
    ).toEqual(['v1', 'v5']);

    expect(
      filterVehicles(SAMPLE_FLEET, {
        ...DEFAULT_FILTERS,
        ageBracket: 'aging',
      }).map((v) => v.id),
    ).toEqual(['v2', 'v4']);

    expect(
      filterVehicles(SAMPLE_FLEET, {
        ...DEFAULT_FILTERS,
        ageBracket: 'critical',
      }).map((v) => v.id),
    ).toEqual(['v3']);
  });

  it('returns empty array when Make and Model do not match (cascading reset case)', () => {
    const filters: InventoryFilters = {
      ...DEFAULT_FILTERS,
      make: 'Toyota',
      model: 'F-150',
    };
    expect(filterVehicles(SAMPLE_FLEET, filters)).toEqual([]);
  });
});

describe('sortVehicles (US-04)', () => {
  it('sorts oldest first by default (AC-04.1, AC-04.2) without mutating input', () => {
    const snapshot = SAMPLE_FLEET.map((v) => v.id);
    const sorted = sortVehicles(SAMPLE_FLEET);
    expect(sorted.map((v) => v.id)).toEqual(['v3', 'v4', 'v2', 'v1', 'v5']);
    expect(SAMPLE_FLEET.map((v) => v.id)).toEqual(snapshot);
  });

  it('sorts newest first when days_asc is selected', () => {
    const sorted = sortVehicles(SAMPLE_FLEET, 'days_asc');
    expect(sorted.map((v) => v.id)).toEqual(['v5', 'v1', 'v2', 'v4', 'v3']);
  });

  it('sorts by price descending and ascending', () => {
    expect(sortVehicles(SAMPLE_FLEET, 'price_desc').map((v) => v.id)).toEqual([
      'v1',
      'v2',
      'v3',
      'v5',
      'v4',
    ]);
    expect(sortVehicles(SAMPLE_FLEET, 'price_asc').map((v) => v.id)).toEqual([
      'v4',
      'v5',
      'v3',
      'v2',
      'v1',
    ]);
  });

  it('sorts by action_status with unassigned vehicles first (oldest first tie-break)', () => {
    const sorted = sortVehicles(SAMPLE_FLEET, 'action_status');
    // Unassigned: v3 (121d), v1 (90d), v5 (30d); Assigned: v4 (Auction Scheduled), v2 (Price Reduction Planned)
    expect(sorted.map((v) => v.id)).toEqual(['v3', 'v1', 'v5', 'v4', 'v2']);
  });
});

describe('computeKpiSummary', () => {
  it('returns zeroed metrics and never NaN for empty lists', () => {
    const kpi = computeKpiSummary([], []);
    expect(kpi).toEqual({
      totalStock: 0,
      filteredCount: 0,
      agingCount: 0,
      averageDays: 0,
      agingStockValue: 0,
    });
    expect(Number.isNaN(kpi.averageDays)).toBe(false);
    expect(Number.isNaN(kpi.agingStockValue)).toBe(false);
  });

  it('computes totals for full fleet and filtered slices accurately', () => {
    const fullKpi = computeKpiSummary(SAMPLE_FLEET, SAMPLE_FLEET);
    // Aging (>90d): v2 (91d, $41k), v3 (121d, $38k), v4 (120d, $29k) => count 3, value $108k
    // Total days: 90 + 91 + 121 + 120 + 30 = 452 => avg 90.4
    expect(fullKpi).toEqual({
      totalStock: 5,
      filteredCount: 5,
      agingCount: 3,
      averageDays: 90.4,
      agingStockValue: 108000,
    });

    const fordOnly = filterVehicles(SAMPLE_FLEET, {
      ...DEFAULT_FILTERS,
      make: 'Ford',
    });
    const fordKpi = computeKpiSummary(SAMPLE_FLEET, fordOnly);
    // Ford: v1 (90d, not aging), v2 (91d, $41k), v3 (121d, $38k) => agingCount 2, value $79k, avg (90+91+121)/3 = 100.7
    expect(fordKpi).toEqual({
      totalStock: 5,
      filteredCount: 3,
      agingCount: 2,
      averageDays: 100.7,
      agingStockValue: 79000,
    });
  });
});
