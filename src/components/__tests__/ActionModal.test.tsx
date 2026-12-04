import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActionModal } from '@/components/ActionModal';
import { DashboardShell } from '@/components/DashboardShell';
import * as inventoryClient from '@/lib/inventoryClient';
import type { Vehicle } from '@/types';

const BASE_VEHICLES: Vehicle[] = [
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
    actionHistory: [
      {
        status: 'PRICE_REDUCTION_PLANNED',
        note: 'Drop by $1,500 on Friday',
        updatedAt: '2026-12-01T10:00:00Z',
      },
    ],
  },
];

describe('ActionModal & DashboardShell Action Logging', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs a new action, updates the DashboardShell row, and announces confirmation in aria-live="polite" (AC-03.1)', async () => {
    const user = userEvent.setup();

    vi.spyOn(inventoryClient, 'fetchVehicles').mockResolvedValue({
      items: BASE_VEHICLES,
      total: BASE_VEHICLES.length,
      correlationId: 'corr-load-1',
      readOnlyFallback: false,
    });

    const updatedExplorer: Vehicle = {
      ...BASE_VEHICLES[0],
      currentAction: {
        status: 'MARKETING_BOOST',
        note: 'Feature on weekend homepage banner',
        updatedAt: '2026-12-04T12:30:00Z',
      },
      actionHistory: [
        {
          status: 'MARKETING_BOOST',
          note: 'Feature on weekend homepage banner',
          updatedAt: '2026-12-04T12:30:00Z',
        },
      ],
    };

    const updateSpy = vi
      .spyOn(inventoryClient, 'updateVehicleAction')
      .mockResolvedValue({
        vehicle: updatedExplorer,
        correlationId: 'corr-save-1',
        readOnlyFallback: false,
      });

    render(<DashboardShell />);

    await waitFor(() => {
      expect(screen.getByText('Showing 2 of 2 vehicles')).toBeInTheDocument();
    });

    const rows = screen.getAllByRole('row').slice(1);
    const explorerRow = rows[0];
    const logButton = within(explorerRow).getByRole('button', {
      name: 'Log Action',
    });

    await user.click(logButton);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByText('2023 Ford Explorer')).toBeInTheDocument();
    expect(
      within(dialog).getByText(/VIN 1FT8W2BT5MEC00135 · Stock #STK-135/i),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('0 / 500')).toBeInTheDocument();

    await user.selectOptions(
      within(dialog).getByLabelText('Proposed Action'),
      'MARKETING_BOOST',
    );
    await user.type(
      within(dialog).getByLabelText(/Manager Note/i),
      'Feature on weekend homepage banner',
    );
    expect(within(dialog).getByText('34 / 500')).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: 'Save Action' }),
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(updateSpy).toHaveBeenCalledWith(
      'veh-135',
      {
        actionStatus: 'MARKETING_BOOST',
        note: 'Feature on weekend homepage banner',
      },
      { vehicle: BASE_VEHICLES[0] },
    );

    const updatedRows = screen.getAllByRole('row').slice(1);
    expect(
      within(updatedRows[0]).getByText('Marketing Boost / Campaign'),
    ).toBeInTheDocument();
    expect(
      within(updatedRows[0]).getByText('Feature on weekend homepage banner'),
    ).toBeInTheDocument();
    expect(
      within(updatedRows[0]).getByRole('button', { name: 'Update Action' }),
    ).toBeInTheDocument();

    const liveConfirmation = screen.getByRole('status');
    expect(liveConfirmation).toHaveAttribute('aria-live', 'polite');
    expect(liveConfirmation).toHaveTextContent(
      /Marketing Boost \/ Campaign saved for 2023 Ford Explorer/i,
    );
  });

  it('pre-populates existing action, displays actionHistory with timestamps, and updates to new action (AC-03.2, NFR-07)', async () => {
    const user = userEvent.setup();

    vi.spyOn(inventoryClient, 'fetchVehicles').mockResolvedValue({
      items: BASE_VEHICLES,
      total: BASE_VEHICLES.length,
      correlationId: 'corr-load-2',
      readOnlyFallback: false,
    });

    const updatedF150: Vehicle = {
      ...BASE_VEHICLES[1],
      currentAction: {
        status: 'TRANSFER_REQUESTED',
        note: 'Move to Northside branch',
        updatedAt: '2026-12-04T14:00:00Z',
      },
      actionHistory: [
        {
          status: 'TRANSFER_REQUESTED',
          note: 'Move to Northside branch',
          updatedAt: '2026-12-04T14:00:00Z',
        },
        ...BASE_VEHICLES[1].actionHistory,
      ],
    };

    vi.spyOn(inventoryClient, 'updateVehicleAction').mockResolvedValue({
      vehicle: updatedF150,
      correlationId: 'corr-save-2',
      readOnlyFallback: false,
    });

    render(<DashboardShell />);

    await waitFor(() => {
      expect(screen.getByText('Showing 2 of 2 vehicles')).toBeInTheDocument();
    });

    const rows = screen.getAllByRole('row').slice(1);
    const f150Row = rows[1];
    await user.click(
      within(f150Row).getByRole('button', { name: 'Update Action' }),
    );

    const dialog = screen.getByRole('dialog');
    const select = within(dialog).getByLabelText('Proposed Action');
    const noteInput = within(dialog).getByLabelText(/Manager Note/i);

    expect(select).toHaveValue('PRICE_REDUCTION_PLANNED');
    expect(noteInput).toHaveValue('Drop by $1,500 on Friday');

    const historyRegion = within(dialog).getByRole('region', {
      name: 'Recent action history',
    });
    expect(
      within(historyRegion).getByText('Price Reduction Planned'),
    ).toBeInTheDocument();
    expect(
      within(historyRegion).getByText('Drop by $1,500 on Friday'),
    ).toBeInTheDocument();
    const timeEl = historyRegion.querySelector('time');
    expect(timeEl).toHaveAttribute('datetime', '2026-12-01T10:00:00Z');

    await user.selectOptions(select, 'TRANSFER_REQUESTED');
    await user.clear(noteInput);
    await user.type(noteInput, 'Move to Northside branch');
    await user.click(
      within(dialog).getByRole('button', { name: 'Save Action' }),
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    const updatedRows = screen.getAllByRole('row').slice(1);
    expect(
      within(updatedRows[1]).getByText('Transfer Requested'),
    ).toBeInTheDocument();
    expect(
      within(updatedRows[1]).getByText('Move to Northside branch'),
    ).toBeInTheDocument();
  });

  it('prevents submission and shows inline validation prompt when no action is selected (AC-03.3)', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(
      <ActionModal
        vehicle={BASE_VEHICLES[0]}
        isOpen
        isSubmitting={false}
        error={null}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: 'Save Action' }),
    );

    expect(onSubmit).not.toHaveBeenCalled();
    expect(
      within(dialog).getByText(/please select a proposed action before saving/i),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Proposed Action')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('preserves selected status and typed note on save failure and succeeds on Retry (AC-03.4, NFR-08)', async () => {
    const user = userEvent.setup();

    vi.spyOn(inventoryClient, 'fetchVehicles').mockResolvedValue({
      items: BASE_VEHICLES,
      total: BASE_VEHICLES.length,
      correlationId: 'corr-load-retry',
      readOnlyFallback: false,
    });

    const updatedExplorer: Vehicle = {
      ...BASE_VEHICLES[0],
      currentAction: {
        status: 'AUCTION_SCHEDULED',
        note: 'Reserve price $38,500',
        updatedAt: '2026-12-04T15:00:00Z',
      },
      actionHistory: [
        {
          status: 'AUCTION_SCHEDULED',
          note: 'Reserve price $38,500',
          updatedAt: '2026-12-04T15:00:00Z',
        },
      ],
    };

    const updateSpy = vi
      .spyOn(inventoryClient, 'updateVehicleAction')
      .mockRejectedValueOnce(new Error('Temporary server timeout'))
      .mockResolvedValueOnce({
        vehicle: updatedExplorer,
        correlationId: 'corr-save-retry-ok',
        readOnlyFallback: false,
      });

    render(<DashboardShell />);

    await waitFor(() => {
      expect(screen.getByText('Showing 2 of 2 vehicles')).toBeInTheDocument();
    });

    const rows = screen.getAllByRole('row').slice(1);
    await user.click(
      within(rows[0]).getByRole('button', { name: 'Log Action' }),
    );

    const dialog = screen.getByRole('dialog');
    await user.selectOptions(
      within(dialog).getByLabelText('Proposed Action'),
      'AUCTION_SCHEDULED',
    );
    await user.type(
      within(dialog).getByLabelText(/Manager Note/i),
      'Reserve price $38,500',
    );

    await user.click(
      within(dialog).getByRole('button', { name: 'Save Action' }),
    );

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toBeInTheDocument();
    });
    expect(
      within(dialog).getByText('Temporary server timeout'),
    ).toBeInTheDocument();
    // Modal stays open and preserves unsaved inputs (NFR-08)
    expect(within(dialog).getByLabelText('Proposed Action')).toHaveValue(
      'AUCTION_SCHEDULED',
    );
    expect(within(dialog).getByLabelText(/Manager Note/i)).toHaveValue(
      'Reserve price $38,500',
    );

    await user.click(within(dialog).getByRole('button', { name: 'Retry' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(updateSpy).toHaveBeenCalledTimes(2);

    const updatedRows = screen.getAllByRole('row').slice(1);
    expect(
      within(updatedRows[0]).getByText('Auction Scheduled'),
    ).toBeInTheDocument();
    expect(
      within(updatedRows[0]).getByText('Reserve price $38,500'),
    ).toBeInTheDocument();
  });

  it('dismisses on Escape, traps focus inside modal, and returns focus to triggering button (ui-spec.md §6)', async () => {
    const user = userEvent.setup();

    vi.spyOn(inventoryClient, 'fetchVehicles').mockResolvedValue({
      items: BASE_VEHICLES,
      total: BASE_VEHICLES.length,
      correlationId: 'corr-load-focus',
      readOnlyFallback: false,
    });

    render(<DashboardShell />);

    await waitFor(() => {
      expect(screen.getByText('Showing 2 of 2 vehicles')).toBeInTheDocument();
    });

    const rows = screen.getAllByRole('row').slice(1);
    const triggerButton = within(rows[0]).getByRole('button', {
      name: 'Log Action',
    });

    await user.click(triggerButton);

    const dialog = screen.getByRole('dialog');
    const select = within(dialog).getByLabelText('Proposed Action');
    const closeButton = within(dialog).getByRole('button', {
      name: 'Close modal',
    });
    const saveButton = within(dialog).getByRole('button', {
      name: 'Save Action',
    });

    expect(select).toHaveFocus();

    // Shift+Tab from closeButton (first focusable) wraps to saveButton (last focusable)
    closeButton.focus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(saveButton).toHaveFocus();

    // Tab from saveButton wraps back to closeButton
    await user.keyboard('{Tab}');
    expect(closeButton).toHaveFocus();

    // Escape closes modal and returns focus to triggering button
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(triggerButton).toHaveFocus();
  });

  it('locks duplicate submits and Escape close while isSubmitting is true', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSubmit = vi.fn();

    render(
      <ActionModal
        vehicle={BASE_VEHICLES[1]}
        isOpen
        isSubmitting
        error={null}
        onClose={onClose}
        onSubmit={onSubmit}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByRole('button', { name: 'Saving…' }),
    ).toBeDisabled();
    expect(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    ).toBeDisabled();
    expect(
      within(dialog).getByRole('button', { name: 'Close modal' }),
    ).toBeDisabled();

    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('renders XSS-like note strings safely as literal plain text (NFR-04)', async () => {
    const user = userEvent.setup();
    const xssNote = '<script>alert(1)</script><img src=x onerror=alert(2)>';

    vi.spyOn(inventoryClient, 'fetchVehicles').mockResolvedValue({
      items: BASE_VEHICLES,
      total: BASE_VEHICLES.length,
      correlationId: 'corr-load-xss',
      readOnlyFallback: false,
    });

    const updatedExplorer: Vehicle = {
      ...BASE_VEHICLES[0],
      currentAction: {
        status: 'NO_ACTION_NEEDED',
        note: xssNote,
        updatedAt: '2026-12-04T16:00:00Z',
      },
      actionHistory: [
        {
          status: 'NO_ACTION_NEEDED',
          note: xssNote,
          updatedAt: '2026-12-04T16:00:00Z',
        },
      ],
    };

    vi.spyOn(inventoryClient, 'updateVehicleAction').mockResolvedValue({
      vehicle: updatedExplorer,
      correlationId: 'corr-save-xss',
      readOnlyFallback: false,
    });

    const { container } = render(<DashboardShell />);

    await waitFor(() => {
      expect(screen.getByText('Showing 2 of 2 vehicles')).toBeInTheDocument();
    });

    const rows = screen.getAllByRole('row').slice(1);
    await user.click(
      within(rows[0]).getByRole('button', { name: 'Log Action' }),
    );

    const dialog = screen.getByRole('dialog');
    await user.selectOptions(
      within(dialog).getByLabelText('Proposed Action'),
      'NO_ACTION_NEEDED',
    );
    await user.type(within(dialog).getByLabelText(/Manager Note/i), xssNote);
    await user.click(
      within(dialog).getByRole('button', { name: 'Save Action' }),
    );

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText(xssNote)).toBeInTheDocument();

    // Re-open modal and verify actionHistory renders literal text too
    const updatedRows = screen.getAllByRole('row').slice(1);
    await user.click(
      within(updatedRows[0]).getByRole('button', { name: 'Update Action' }),
    );
    const reopenedDialog = screen.getByRole('dialog');
    const historyRegion = within(reopenedDialog).getByRole('region', {
      name: 'Recent action history',
    });
    expect(within(historyRegion).getByText(xssNote)).toBeInTheDocument();
  });

  it('surfaces Read-Only Mode banner when updateVehicleAction falls back to localStorage', async () => {
    const user = userEvent.setup();

    vi.spyOn(inventoryClient, 'fetchVehicles').mockResolvedValue({
      items: BASE_VEHICLES,
      total: BASE_VEHICLES.length,
      correlationId: 'corr-load-ro',
      readOnlyFallback: false,
    });

    const updatedExplorer: Vehicle = {
      ...BASE_VEHICLES[0],
      currentAction: {
        status: 'PRICE_REDUCTION_PLANNED',
        updatedAt: '2026-12-04T16:10:00Z',
      },
      actionHistory: [
        {
          status: 'PRICE_REDUCTION_PLANNED',
          updatedAt: '2026-12-04T16:10:00Z',
        },
      ],
    };

    vi.spyOn(inventoryClient, 'updateVehicleAction').mockResolvedValue({
      vehicle: updatedExplorer,
      correlationId: 'corr-save-ro',
      readOnlyFallback: true,
    });

    render(<DashboardShell />);

    await waitFor(() => {
      expect(screen.getByText('Showing 2 of 2 vehicles')).toBeInTheDocument();
    });

    const rows = screen.getAllByRole('row').slice(1);
    await user.click(
      within(rows[0]).getByRole('button', { name: 'Log Action' }),
    );

    const dialog = screen.getByRole('dialog');
    await user.selectOptions(
      within(dialog).getByLabelText('Proposed Action'),
      'PRICE_REDUCTION_PLANNED',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Save Action' }),
    );

    await waitFor(() => {
      expect(screen.getByText('Read-Only Mode')).toBeInTheDocument();
    });
  });
});
