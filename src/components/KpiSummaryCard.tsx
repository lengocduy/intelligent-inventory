export type KpiTone = 'default' | 'warning' | 'critical';

export interface KpiSummaryCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  tone?: KpiTone;
  onClick?: () => void;
  isActive?: boolean;
  isLoading?: boolean;
  hasError?: boolean;
}

const TONE_BORDER_CLASSES: Record<KpiTone, string> = {
  default: 'border-border-subtle',
  warning: 'border-status-aging-border',
  critical: 'border-status-critical-border',
};

const TONE_VALUE_CLASSES: Record<KpiTone, string> = {
  default: 'text-text-primary',
  warning: 'text-status-aging',
  critical: 'text-status-critical',
};

/**
 * Displays a single dealership KPI metric with loading skeleton, error dash, and optional quick-filter action.
 */
export function KpiSummaryCard({
  label,
  value,
  sublabel,
  tone = 'default',
  onClick,
  isActive = false,
  isLoading = false,
  hasError = false,
}: KpiSummaryCardProps) {
  if (isLoading) {
    return (
      <div
        className="rounded-lg border border-border-subtle bg-surface-card p-space-md shadow-xs"
        aria-busy="true"
        aria-label={`Loading ${label}`}
      >
        <div className="h-4 w-28 animate-pulse rounded-sm bg-surface-subtle" />
        <div className="mt-space-sm h-8 w-20 animate-pulse rounded-sm bg-surface-subtle" />
        <div className="mt-space-sm h-3 w-36 animate-pulse rounded-sm bg-surface-subtle" />
      </div>
    );
  }

  const activeRingClass = isActive
    ? 'ring-2 ring-focus-ring bg-status-aging-bg/40'
    : 'bg-surface-card';

  const baseClass = `w-full rounded-lg border p-space-md text-left shadow-xs transition-colors ${TONE_BORDER_CLASSES[tone]} ${activeRingClass}`;

  const content = (
    <>
      <p className="text-xs font-medium tracking-wide text-text-secondary uppercase">
        {label}
      </p>
      <p
        className={`mt-space-xs font-mono text-2xl font-semibold ${
          hasError ? 'text-text-muted' : TONE_VALUE_CLASSES[tone]
        }`}
      >
        {hasError ? '—' : value}
      </p>
      {sublabel ? (
        <p className="mt-space-xs text-xs text-text-muted">{sublabel}</p>
      ) : null}
    </>
  );

  if (onClick && !hasError) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={isActive}
        className={`${baseClass} min-h-11 cursor-pointer hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring`}
      >
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}
