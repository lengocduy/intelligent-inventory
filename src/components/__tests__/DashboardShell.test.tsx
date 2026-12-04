import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DashboardShell } from '@/components/DashboardShell';
import * as inventoryClient from '@/lib/inventoryClient';
import type { Vehicle } from '@/types';

const MOCK_VEHICLES: Vehicle[] = [
  {
    id: 'veh-90',
    vin: '1HGCM82633A000090',
    stockNumber: 'STK-090',
    make: 'Toyota',
    model: 'Camry',
    year: 2024,
    price: 28000,
    arrivedAt: '2026-09-05T00:00:00Z',
    daysInInventory: 90,
    currentAction: null,
    actionHistory: [],
  },
  {
    id: 'veh-91',
    vin: '1FTFW1E84MFA00091',
    stockNumber: 'STK-091',
    make: 'Ford',
    model: 'F-150',
    year: 2023,
    price: 45000,
    arrivedAt: '2026-09-04T00:00:00Z',
    daysInInventory: 91,
    currentAction: {
      status: 'PRICE_REDUCTION_PLANNED',
      note: 'Drop by $1,500 on Friday',
      updatedAt: '2026-12-01T10:00:00Z',
    },
    actionHistory: [],
  },
  {
    id: 'veh-135',
    vin: '1FT8W2BT5MEC00135',
    stockNumber: 'STK-135',
    make: 'Ford',
    model: 'Explorer',
    year: 2023,
    price: 42000,
    arrivedAt: '2026-07-22T00:00:00Z',
    daysInInventory: 135,
    currentAction: null,
    actionHistory: [],
  },
  {
    id: 'veh-45',
    vin: '5YJ3E1EA1PF000045',
    stockNumber: 'STK-045',
    make: 'Toyota',
    model: 'RAV4',
    year: 2025,
    price: 34000,
    arrivedAt: '2026-10-20T00:00:00Z',
    daysInInventory: 45,
    currentAction: null,
    actionHistory: [],
  },
];

describe('DashboardShell', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders loading skeletons then populates vehicles sorted oldest-first by default', async () => {
    let resolveFetch: (value: inventoryClient.FetchVehiclesResult) => void;
    const pendingPromise = new Promise<inventoryClient.FetchVehiclesResult>(
      (resolve) => {
        resolveFetch = resolve;
      },
    );

    vi.spyOn(inventoryClient, 'fetchVehicles').mockReturnValue(pendingPromise);

    render(<DashboardShell />);

    expect(screen.getAllByTestId('inventory-skeleton-row')).toHaveLength(6);
    expect(screen.getByText(/loading dealership inventory/i)).toBeInTheDocument();

    resolveFetch!({
      items: MOCK_VEHICLES,
      total: MOCK_VEHICLES.length,
      correlationId: 'corr-initial-load',
      readOnlyFallback: false,
    });

    await waitFor(() => {
      expect(screen.getByText('Showing 4 of 4 vehicles')).toBeInTheDocument();
    });

    const rows = screen.getAllByRole('row').slice(1);
    expect(rows).toHaveLength(4);
    expect(within(rows[0]).getByText(/2023 Ford Explorer/i)).toBeInTheDocument();
    expect(within(rows[1]).getByText(/2023 Ford F-150/i)).toBeInTheDocument();
    expect(within(rows[2]).getByText(/2024 Toyota Camry/i)).toBeInTheDocument();
    expect(within(rows[3]).getByText(/2025 Toyota RAV4/i)).toBeInTheDocument();
  });

  it('classifies exactly 90 days as Standard, 91 days as Aging, and >120 days as Critical', async () => {
    vi.spyOn(inventoryClient, 'fetchVehicles').mockResolvedValue({
      items: MOCK_VEHICLES,
      total: MOCK_VEHICLES.length,
      correlationId: 'corr-aging-badges',
      readOnlyFallback: false,
    });

    render(<DashboardShell />);

    await waitFor(() => {
      expect(screen.getByText('Showing 4 of 4 vehicles')).toBeInTheDocument();
    });

    const rows = screen.getAllByRole('row').slice(1);
    const explorerRow = rows[0]; // 135 days
    const f150Row = rows[1]; // 91 days
    const camryRow = rows[2]; // 90 days

    expect(within(explorerRow).getByText('Critical (>120d)')).toBeInTheDocument();
    expect(within(f150Row).getByText('Aging (91–120d)')).toBeInTheDocument();
    expect(within(camryRow).getByText('Standard')).toBeInTheDocument();
    expect(within(camryRow).queryByText(/aging/i)).not.toBeInTheDocument();
  });

  it('supports multi-criteria AND filtering and cascading Model reset (BR-04, BR-05)', async () => {
    const user = userEvent.setup();

    vi.spyOn(inventoryClient, 'fetchVehicles').mockResolvedValue({
      items: MOCK_VEHICLES,
      total: MOCK_VEHICLES.length,
      correlationId: 'corr-filters',
      readOnlyFallback: false,
    });

    render(<DashboardShell />);

    await waitFor(() => {
      expect(screen.getByText('Showing 4 of 4 vehicles')).toBeInTheDocument();
    });

    const makeSelect = screen.getByLabelText('Make');
    const modelSelect = screen.getByLabelText('Model');
    const ageBracketSelect = screen.getByLabelText('Age Bracket');

    // Select Toyota -> Model options narrow to Camry and RAV4
    await user.selectOptions(makeSelect, 'Toyota');
    const toyotaModels = within(modelSelect)
      .getAllByRole('option')
      .map((opt) => opt.textContent);
    expect(toyotaModels).toEqual(['All Models', 'Camry', 'RAV4']);

    await user.selectOptions(modelSelect, 'Camry');
    expect(screen.getByText('Showing 1 of 4 vehicles')).toBeInTheDocument();
    expect(screen.getByText(/2024 Toyota Camry/i)).toBeInTheDocument();

    // Switch Make to Ford -> incompatible Model 'Camry' resets cleanly
    await user.selectOptions(makeSelect, 'Ford');
    expect(modelSelect).toHaveValue('');
    const fordModels = within(modelSelect)
      .getAllByRole('option')
      .map((opt) => opt.textContent);
    expect(fordModels).toEqual(['All Models', 'Explorer', 'F-150']);

    // Combine with Age Bracket = Critical (>120d) -> logical AND leaves only Explorer
    await user.selectOptions(ageBracketSelect, 'critical');
    expect(screen.getByText('Showing 1 of 4 vehicles')).toBeInTheDocument();
    expect(screen.getByText(/2023 Ford Explorer/i)).toBeInTheDocument();
    expect(screen.queryByText(/2023 Ford F-150/i)).not.toBeInTheDocument();
  });

  it('isolates aging vehicles (>90d) with 1-click Aging Stock Only toggle (AC-02.3)', async () => {
    const user = userEvent.setup();

    vi.spyOn(inventoryClient, 'fetchVehicles').mockResolvedValue({
      items: MOCK_VEHICLES,
      total: MOCK_VEHICLES.length,
      correlationId: 'corr-aging-toggle',
      readOnlyFallback: false,
    });

    render(<DashboardShell />);

    await waitFor(() => {
      expect(screen.getByText('Showing 4 of 4 vehicles')).toBeInTheDocument();
    });

    const toggleButton = screen.getByRole('button', {
      name: /aging stock only \(>90d\)/i,
    });
    expect(toggleButton).toHaveAttribute('aria-pressed', 'false');

    await user.click(toggleButton);

    expect(toggleButton).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Showing 2 of 4 vehicles')).toBeInTheDocument();
    expect(screen.getByText(/2023 Ford Explorer/i)).toBeInTheDocument();
    expect(screen.getByText(/2023 Ford F-150/i)).toBeInTheDocument();
    expect(screen.queryByText(/2024 Toyota Camry/i)).not.toBeInTheDocument();
  });

  it('shows empty state when zero vehicles match and resets all filters via CTA (AC-01.3)', async () => {
    const user = userEvent.setup();

    vi.spyOn(inventoryClient, 'fetchVehicles').mockResolvedValue({
      items: MOCK_VEHICLES,
      total: MOCK_VEHICLES.length,
      correlationId: 'corr-empty-state',
      readOnlyFallback: false,
    });

    render(<DashboardShell />);

    await waitFor(() => {
      expect(screen.getByText('Showing 4 of 4 vehicles')).toBeInTheDocument();
    });

    await user.selectOptions(screen.getByLabelText('Make'), 'Toyota');
    await user.selectOptions(screen.getByLabelText('Age Bracket'), 'critical');

    expect(screen.getByText('Showing 0 of 4 vehicles')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /no vehicles match your filters/i }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /reset all filters/i }),
    );

    expect(screen.getByText('Showing 4 of 4 vehicles')).toBeInTheDocument();
    expect(screen.getByLabelText('Make')).toHaveValue('');
    expect(screen.getByLabelText('Age Bracket')).toHaveValue('all');
  });

  it('displays recoverable error banner and retries loading inventory (AC-01.4)', async () => {
    const user = userEvent.setup();

    const fetchSpy = vi
      .spyOn(inventoryClient, 'fetchVehicles')
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce({
        items: MOCK_VEHICLES,
        total: MOCK_VEHICLES.length,
        correlationId: 'corr-retry-success',
        readOnlyFallback: false,
      });

    render(<DashboardShell />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
    expect(
      screen.getByText(/unable to load vehicle inventory/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText('Showing 4 of 4 vehicles')).toBeInTheDocument();
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('displays degraded read-only notice when readOnlyFallback is true (ui-spec.md §3)', async () => {
    vi.spyOn(inventoryClient, 'fetchVehicles').mockResolvedValue({
      items: MOCK_VEHICLES,
      total: MOCK_VEHICLES.length,
      correlationId: 'corr-readonly-fallback',
      readOnlyFallback: true,
    });

    render(<DashboardShell />);

    await waitFor(() => {
      expect(screen.getByText('Read-Only Mode')).toBeInTheDocument();
    });
    expect(
      screen.getByText(/showing cached local inventory/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Showing 4 of 4 vehicles')).toBeInTheDocument();
  });
});
