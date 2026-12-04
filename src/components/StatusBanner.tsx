import type { ReactNode } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Info,
} from 'lucide-react';

export type StatusBannerTone = 'error' | 'info' | 'success' | 'warning';

export interface StatusBannerProps {
  tone: StatusBannerTone;
  title: string;
  message?: string;
  actionSlot?: ReactNode;
  className?: string;
}

const TONE_STYLES: Record<
  StatusBannerTone,
  {
    containerClass: string;
    Icon: typeof Info;
  }
> = {
  error: {
    containerClass:
      'bg-status-error-bg border-status-error-border text-status-error',
    Icon: AlertOctagon,
  },
  warning: {
    containerClass:
      'bg-status-aging-bg border-status-aging-border text-status-aging',
    Icon: AlertTriangle,
  },
  success: {
    containerClass:
      'bg-status-standard-bg border-status-standard-border text-status-standard',
    Icon: CheckCircle2,
  },
  info: {
    containerClass:
      'bg-status-action-logged-bg border-status-action-logged-border text-status-action-logged',
    Icon: Info,
  },
};

/**
 * Accessible status banner with role="alert" for errors and optional action slot (e.g., Retry).
 */
export function StatusBanner({
  tone,
  title,
  message,
  actionSlot,
  className = '',
}: StatusBannerProps) {
  const { containerClass, Icon } = TONE_STYLES[tone];
  const isError = tone === 'error';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className={`flex flex-col gap-space-sm rounded-md border p-space-md sm:flex-row sm:items-center sm:justify-between ${containerClass} ${className}`.trim()}
    >
      <div className="flex items-start gap-space-sm">
        <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold">{title}</p>
          {message ? <p className="mt-space-xs text-sm opacity-90">{message}</p> : null}
        </div>
      </div>
      {actionSlot ? <div className="shrink-0">{actionSlot}</div> : null}
    </div>
  );
}
