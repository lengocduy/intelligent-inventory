'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { AgingBadge } from '@/components/AgingBadge';
import { StatusBanner } from '@/components/StatusBanner';
import {
  ACTION_STATUS_LABELS,
  ACTION_STATUS_OPTIONS,
  MAX_NOTE_LENGTH,
} from '@/lib/constants';
import type { ActionStatus, UpdateActionPayload, Vehicle } from '@/types';

export interface ActionModalProps {
  vehicle: Vehicle | null;
  isOpen: boolean;
  isSubmitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (payload: UpdateActionPayload) => Promise<void> | void;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function formatHistoryTimestamp(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return isoTimestamp;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed);
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter(
    (element) =>
      !element.hasAttribute('disabled') &&
      element.getAttribute('aria-hidden') !== 'true',
  );
}

interface ActionModalDialogProps {
  vehicle: Vehicle;
  isSubmitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (payload: UpdateActionPayload) => Promise<void> | void;
}

function ActionModalDialog({
  vehicle,
  isSubmitting,
  error,
  onClose,
  onSubmit,
}: ActionModalDialogProps) {
  const [selectedStatus, setSelectedStatus] = useState<ActionStatus | ''>(
    vehicle.currentAction?.status ?? '',
  );
  const [note, setNote] = useState<string>(vehicle.currentAction?.note ?? '');
  const [validationError, setValidationError] = useState<string | null>(null);

  const headingId = useId();
  const statusSelectId = useId();
  const statusErrorId = useId();
  const noteTextareaId = useId();
  const noteCounterId = useId();

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const selectRef = useRef<HTMLSelectElement | null>(null);

  useEffect(() => {
    selectRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!isSubmitting) {
          event.preventDefault();
          onClose();
        }
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) {
        return;
      }

      const focusable = getFocusableElements(dialogRef.current);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const firstElement = focusable[0];
      const lastElement = focusable[focusable.length - 1];
      const activeElement = document.activeElement;

      if (event.shiftKey) {
        if (
          activeElement === firstElement ||
          !dialogRef.current.contains(activeElement)
        ) {
          event.preventDefault();
          lastElement.focus();
        }
      } else if (
        activeElement === lastElement ||
        !dialogRef.current.contains(activeElement)
      ) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSubmitting, onClose]);

  const submitCurrentAction = () => {
    if (isSubmitting) {
      return;
    }

    if (!selectedStatus) {
      setValidationError('Please select a proposed action before saving.');
      selectRef.current?.focus();
      return;
    }

    if (note.length > MAX_NOTE_LENGTH) {
      setValidationError(
        `Manager note must be ${MAX_NOTE_LENGTH} characters or fewer.`,
      );
      return;
    }

    setValidationError(null);
    const trimmedNote = note.trim();
    void onSubmit({
      actionStatus: selectedStatus,
      ...(trimmedNote ? { note: trimmedNote } : {}),
    });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submitCurrentAction();
  };

  const isUpdate = Boolean(vehicle.currentAction);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-text-primary/50 p-space-md backdrop-blur-[1px]"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="my-auto max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg border border-border-subtle bg-surface-elevated p-space-lg shadow-xl"
      >
        <div className="flex items-start justify-between gap-space-md border-b border-border-subtle pb-space-md">
          <div className="space-y-space-xs">
            <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">
              {isUpdate ? 'Update Vehicle Action' : 'Log Vehicle Action'}
            </p>
            <h2
              id={headingId}
              className="font-heading text-lg font-bold text-text-primary"
            >
              {vehicle.year} {vehicle.make} {vehicle.model}
            </h2>
            <p className="font-mono text-xs text-text-secondary">
              VIN {vehicle.vin} · Stock #{vehicle.stockNumber}
            </p>
            <div className="flex flex-wrap items-center gap-space-sm pt-space-xs">
              <span className="font-mono text-xs font-semibold text-text-primary">
                {vehicle.daysInInventory} days in inventory
              </span>
              <AgingBadge daysInInventory={vehicle.daysInInventory} />
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md border border-border-subtle bg-surface-card text-text-secondary hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-60"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-space-md space-y-space-md">
          {error ? (
            <StatusBanner
              tone="error"
              title="Unable to save action"
              message={error}
              actionSlot={
                <button
                  type="button"
                  onClick={submitCurrentAction}
                  disabled={isSubmitting}
                  className="inline-flex min-h-11 items-center gap-space-xs rounded-md border border-status-error-border bg-surface-card px-space-md py-space-xs text-sm font-semibold text-status-error hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              }
            />
          ) : null}

          <div>
            <label
              htmlFor={statusSelectId}
              className="block text-sm font-semibold text-text-primary"
            >
              Proposed Action
            </label>
            <select
              ref={selectRef}
              id={statusSelectId}
              value={selectedStatus}
              disabled={isSubmitting}
              aria-invalid={Boolean(validationError)}
              aria-describedby={validationError ? statusErrorId : undefined}
              onChange={(event) => {
                setSelectedStatus(event.target.value as ActionStatus | '');
                if (validationError) {
                  setValidationError(null);
                }
              }}
              className="mt-space-xs block min-h-11 w-full rounded-md border border-border-strong bg-surface-card px-space-sm py-space-xs text-sm text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="">Select an action…</option>
              {ACTION_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {validationError ? (
              <p
                id={statusErrorId}
                role="alert"
                className="mt-space-xs text-xs font-medium text-status-error"
              >
                {validationError}
              </p>
            ) : null}
          </div>

          <div>
            <div className="flex items-center justify-between gap-space-sm">
              <label
                htmlFor={noteTextareaId}
                className="block text-sm font-semibold text-text-primary"
              >
                Manager Note (Optional)
              </label>
              <span
                id={noteCounterId}
                className="font-mono text-xs text-text-muted"
              >
                {note.length} / {MAX_NOTE_LENGTH}
              </span>
            </div>
            <textarea
              id={noteTextareaId}
              value={note}
              maxLength={MAX_NOTE_LENGTH}
              rows={3}
              disabled={isSubmitting}
              aria-describedby={noteCounterId}
              placeholder="Add context for your dealership team (e.g., pricing adjustment target)…"
              onChange={(event) => setNote(event.target.value)}
              className="mt-space-xs block w-full rounded-md border border-border-strong bg-surface-card p-space-sm text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>

          <section
            aria-label="Recent action history"
            className="rounded-md border border-border-subtle bg-surface-subtle/50 p-space-md"
          >
            <h3 className="text-xs font-semibold tracking-wide text-text-secondary uppercase">
              Recent Action History
            </h3>
            {vehicle.actionHistory.length === 0 ? (
              <p className="mt-space-xs text-xs text-text-muted">
                No previous actions logged for this vehicle.
              </p>
            ) : (
              <ul className="mt-space-sm space-y-space-sm">
                {vehicle.actionHistory.map((entry, index) => (
                  <li
                    key={`${entry.updatedAt}-${entry.status}-${index}`}
                    className="rounded-sm border border-border-subtle bg-surface-card p-space-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-space-xs">
                      <span className="text-xs font-semibold text-text-primary">
                        {ACTION_STATUS_LABELS[entry.status]}
                      </span>
                      <time
                        dateTime={entry.updatedAt}
                        className="font-mono text-xs text-text-muted"
                      >
                        {formatHistoryTimestamp(entry.updatedAt)}
                      </time>
                    </div>
                    {entry.note ? (
                      <p className="mt-space-xs text-xs text-text-secondary">
                        {entry.note}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="flex flex-col-reverse gap-space-sm border-t border-border-subtle pt-space-md sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-border-strong bg-surface-card px-space-md py-space-sm text-sm font-medium text-text-primary hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-status-action-logged-border bg-status-action-logged px-space-md py-space-sm text-sm font-semibold text-text-inverse hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Saving…' : 'Save Action'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * Accessible modal dialog for logging or updating a dealership action on a vehicle.
 */
export function ActionModal({
  vehicle,
  isOpen,
  isSubmitting,
  error,
  onClose,
  onSubmit,
}: ActionModalProps) {
  if (!isOpen || !vehicle) {
    return null;
  }

  return (
    <ActionModalDialog
      key={vehicle.id}
      vehicle={vehicle}
      isSubmitting={isSubmitting}
      error={error}
      onClose={onClose}
      onSubmit={onSubmit}
    />
  );
}
