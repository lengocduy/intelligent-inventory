import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as inventoryClient from '@/lib/inventoryClient';
import HomePage from '../page';

describe('HomePage smoke test', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the dashboard heading inside a main landmark and loads inventory', async () => {
    vi.spyOn(inventoryClient, 'fetchVehicles').mockResolvedValue({
      items: [],
      total: 0,
      correlationId: 'corr-smoke-test',
      readOnlyFallback: false,
    });

    render(<HomePage />);

    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /intelligent inventory dashboard/i }),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(
        screen.getByText(/showing 0 of 0 vehicles/i),
      ).toBeInTheDocument();
    });
  });
});
