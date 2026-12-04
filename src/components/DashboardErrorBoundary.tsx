'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { StatusBanner } from '@/components/StatusBanner';
import { logger } from '@/lib/logger';

export interface DashboardErrorBoundaryProps {
  children: ReactNode;
  onReset?: () => void;
}

interface DashboardErrorBoundaryState {
  hasError: boolean;
}

/**
 * Catches unexpected rendering errors inside the dashboard and logs via structured logger (design.md §8.4).
 */
export class DashboardErrorBoundary extends Component<
  DashboardErrorBoundaryProps,
  DashboardErrorBoundaryState
> {
  state: DashboardErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): DashboardErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    logger.error({
      event: 'ui.dashboard.render_error',
      metadata: {
        errorName: error.name,
        hasComponentStack: Boolean(info.componentStack),
      },
    });
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <section aria-label="Dashboard error" className="py-space-md">
          <StatusBanner
            tone="error"
            title="Something went wrong displaying the inventory dashboard"
            message="Please retry to reload the view. If the issue persists, refresh the page."
            actionSlot={
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex min-h-11 items-center gap-space-xs rounded-md border border-status-error-border bg-surface-card px-space-md py-space-sm text-sm font-medium text-status-error hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Retry</span>
              </button>
            }
          />
        </section>
      );
    }

    return this.props.children;
  }
}
