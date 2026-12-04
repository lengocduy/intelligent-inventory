import type {
  ActionStatus,
  AgeBracket,
  AgingTier,
  InventoryFilters,
  SortOption,
} from '@/types';

export const AGING_THRESHOLD_DAYS = 90;
export const CRITICAL_AGING_THRESHOLD_DAYS = 120;
export const MAX_NOTE_LENGTH = 500;

export const ACTION_STATUSES: readonly ActionStatus[] = [
  'PRICE_REDUCTION_PLANNED',
  'TRANSFER_REQUESTED',
  'AUCTION_SCHEDULED',
  'MARKETING_BOOST',
  'NO_ACTION_NEEDED',
] as const;

export const ACTION_STATUS_LABELS: Record<ActionStatus, string> = {
  PRICE_REDUCTION_PLANNED: 'Price Reduction Planned',
  TRANSFER_REQUESTED: 'Transfer Requested',
  AUCTION_SCHEDULED: 'Auction Scheduled',
  MARKETING_BOOST: 'Marketing Boost / Campaign',
  NO_ACTION_NEEDED: 'No Action Needed',
};

export const ACTION_STATUS_OPTIONS: ReadonlyArray<{
  value: ActionStatus;
  label: string;
}> = ACTION_STATUSES.map((status) => ({
  value: status,
  label: ACTION_STATUS_LABELS[status],
}));

export const AGING_TIER_LABELS: Record<AgingTier, string> = {
  standard: 'Standard',
  aging: 'Aging (91–120d)',
  critical: 'Critical (>120d)',
};

export const AGE_BRACKET_OPTIONS: ReadonlyArray<{
  value: AgeBracket;
  label: string;
}> = [
  { value: 'all', label: 'All Ages' },
  { value: 'standard', label: 'Standard (≤ 90 days)' },
  { value: 'aging', label: 'Aging (91–120 days)' },
  { value: 'critical', label: 'Critical (> 120 days)' },
];

export const SORT_OPTION_LABELS: Record<SortOption, string> = {
  days_desc: 'Days in Inventory (Oldest First)',
  days_asc: 'Days in Inventory (Newest First)',
  price_desc: 'Price (High to Low)',
  price_asc: 'Price (Low to High)',
  action_status: 'Action Status (Unassigned First)',
};

export const SORT_OPTIONS: ReadonlyArray<{
  value: SortOption;
  label: string;
}> = [
  { value: 'days_desc', label: SORT_OPTION_LABELS.days_desc },
  { value: 'days_asc', label: SORT_OPTION_LABELS.days_asc },
  { value: 'price_desc', label: SORT_OPTION_LABELS.price_desc },
  { value: 'price_asc', label: SORT_OPTION_LABELS.price_asc },
  { value: 'action_status', label: SORT_OPTION_LABELS.action_status },
];

export const DEFAULT_SORT_BY: SortOption = 'days_desc';

export const DEFAULT_FILTERS: InventoryFilters = {
  make: '',
  model: '',
  ageBracket: 'all',
  agingOnly: false,
};

export const API_ROUTES = {
  HEALTH: '/api/v1/health',
  VEHICLES: '/api/v1/vehicles',
  vehicleAction: (id: string): string =>
    `/api/v1/vehicles/${encodeURIComponent(id)}/action`,
} as const;

export const ERROR_CODES = {
  STORE_READ_ONLY: 'STORE_READ_ONLY',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export const CORRELATION_ID_HEADER = 'X-Correlation-ID';
export const TRACEPARENT_HEADER = 'traceparent';
