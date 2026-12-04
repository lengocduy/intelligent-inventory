export type ActionStatus =
  | 'PRICE_REDUCTION_PLANNED'
  | 'TRANSFER_REQUESTED'
  | 'AUCTION_SCHEDULED'
  | 'MARKETING_BOOST'
  | 'NO_ACTION_NEEDED';

export type AgingTier = 'standard' | 'aging' | 'critical';

export type AgeBracket = AgingTier | 'all';

export type SortOption =
  | 'days_desc'
  | 'days_asc'
  | 'price_desc'
  | 'price_asc'
  | 'action_status';

export interface VehicleAction {
  status: ActionStatus;
  note?: string;
  updatedAt: string;
}

export interface Vehicle {
  id: string;
  vin: string;
  stockNumber: string;
  make: string;
  model: string;
  year: number;
  price: number;
  arrivedAt: string;
  daysInInventory: number;
  currentAction: VehicleAction | null;
  actionHistory: VehicleAction[];
}

export interface InventoryFilters {
  make: string;
  model: string;
  ageBracket: AgeBracket;
  agingOnly: boolean;
}

export interface KpiSummary {
  totalStock: number;
  filteredCount: number;
  agingCount: number;
  averageDays: number;
  agingStockValue: number;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  correlationId: string;
}

export interface ApiErrorEnvelope {
  error: ApiErrorDetail;
}

export interface VehiclesResponse {
  items: Vehicle[];
  total: number;
}

export interface UpdateActionPayload {
  actionStatus: ActionStatus;
  note?: string;
}

export interface HealthResponse {
  status: string;
  timestamp: string;
}
