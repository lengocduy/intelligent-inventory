import { AlertOctagon, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { classifyAging } from '@/domain/inventoryRules';
import { AGING_TIER_LABELS } from '@/lib/constants';
import type { AgingTier } from '@/types';

export interface AgingBadgeProps {
  daysInInventory: number;
  className?: string;
}

const TIER_STYLES: Record<
  AgingTier,
  {
    containerClass: string;
    Icon: typeof CheckCircle2;
  }
> = {
  standard: {
    containerClass:
      'bg-status-standard-bg text-status-standard border-status-standard-border',
    Icon: CheckCircle2,
  },
  aging: {
    containerClass:
      'bg-status-aging-bg text-status-aging border-status-aging-border',
    Icon: AlertTriangle,
  },
  critical: {
    containerClass:
      'bg-status-critical-bg text-status-critical border-status-critical-border',
    Icon: AlertOctagon,
  },
};

/**
 * Displays a vehicle's aging classification with icon + text + semantic color (WCAG 2.2 non-color-only).
 */
export function AgingBadge({ daysInInventory, className = '' }: AgingBadgeProps) {
  const tier = classifyAging(daysInInventory);
  const { containerClass, Icon } = TIER_STYLES[tier];
  const label = AGING_TIER_LABELS[tier];

  return (
    <span
      className={`inline-flex items-center gap-space-xs rounded-sm border px-space-sm py-space-xs text-xs font-semibold whitespace-nowrap ${containerClass} ${className}`.trim()}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
