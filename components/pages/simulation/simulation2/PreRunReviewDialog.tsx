'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
} from 'react';
import { Plus, ServerCog, Trash2 } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { NodeCpuUsageItem } from '@/lib/api/nodeMonitoring';
import { getManualMpiAvailableSlots, getMpiSlotValidationError } from './mpiSlotCapacity';

const MPI_NODE_OPTIONS = Array.from(
  { length: 30 },
  (_, index) => `i${String(index + 1).padStart(3, '0')}`,
);

interface MpiNodeRow {
  id: number;
  node: string;
  slot: string;
}

interface PreRunReviewDialogProps {
  /** Optional presentation for selecting preparation options without submitting a Job. */
  labels?: { title: string; description: string; confirm: string };
  open: boolean;
  isVerifying: boolean;
  error: string | null;
  canViewNodeCpuUsage?: boolean;
  nodeCpuUsageItems?: NodeCpuUsageItem[];
  isLoadingNodeCpuUsage?: boolean;
  isNodeCpuUsageError?: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (mpiNodes: string[]) => void | Promise<void>;
  onCloseAutoFocus?: ComponentProps<typeof DialogContent>['onCloseAutoFocus'];
}

function createInitialMpiNodeRows(): MpiNodeRow[] {
  return [{ id: 1, node: MPI_NODE_OPTIONS[0], slot: '1' }];
}

function formatNodeCpuUsage(value: number | null | undefined, locale: string): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;

  return `${value.toLocaleString(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

function NodeOptionLabel({
  node,
  cpuUsagePercent,
  availableCpuSlots,
  availableSlotsLabel,
  locale,
  showCpuUsage,
  isLoading,
  usageLabel,
  loadingLabel,
  unavailableLabel,
}: {
  node: string;
  cpuUsagePercent: number | null | undefined;
  availableCpuSlots: number | undefined;
  availableSlotsLabel: string;
  locale: string;
  showCpuUsage: boolean;
  isLoading: boolean;
  usageLabel: string;
  loadingLabel: string;
  unavailableLabel: string;
}) {
  const formattedUsage = formatNodeCpuUsage(cpuUsagePercent, locale);
  const formattedSlots = typeof availableCpuSlots === 'number' && Number.isFinite(availableCpuSlots)
    ? availableCpuSlots.toLocaleString(locale, { maximumFractionDigits: 0 })
    : isLoading ? '…' : '—';
  const usageText = formattedUsage ?? (isLoading ? '…' : '—');
  const accessibleUsageText = formattedUsage
    ? `${usageLabel}: ${formattedUsage}`
    : isLoading
      ? loadingLabel
      : unavailableLabel;
  const usageTone = formattedUsage === null
    ? 'border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-inset,#eef3f8)] text-[var(--pfm-text-muted,#5d6b7c)]'
    : Number(cpuUsagePercent) >= 90
      ? 'border-[color:color-mix(in_srgb,var(--pfm-status-danger,#b23b47)_30%,transparent)] bg-[var(--pfm-status-danger-soft,#fff0f1)] text-[var(--pfm-status-danger,#b23b47)]'
      : Number(cpuUsagePercent) >= 70
        ? 'border-[color:color-mix(in_srgb,var(--pfm-status-warning,#a15c07)_30%,transparent)] bg-[var(--pfm-status-warning-soft,#fef3c7)] text-[var(--pfm-status-warning,#a15c07)]'
        : 'border-[color:color-mix(in_srgb,var(--pfm-status-info,#1170bd)_30%,transparent)] bg-[var(--pfm-status-info-soft,#e8f2fc)] text-[var(--pfm-status-info,#1170bd)]';

  return (
    <span className="flex w-full min-w-0 flex-col gap-1 text-left">
      <span className="flex w-full min-w-0 items-center justify-between gap-3">
        <span className="truncate font-mono">{node}</span>
        {showCpuUsage && (
          <span
            aria-label={accessibleUsageText}
            title={accessibleUsageText}
            className={`inline-flex min-w-14 shrink-0 justify-center rounded-full border px-2 py-0.5 text-xs font-semibold tabular-nums ${usageTone}`}
          >
            {usageText}
          </span>
        )}
      </span>
      {showCpuUsage && (
        <span className="whitespace-normal text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
          {availableSlotsLabel}: <span className="font-semibold tabular-nums">{formattedSlots}</span>
        </span>
      )}
    </span>
  );
}

/** MPI node and slot selection shown only for manual-MPI execution. */
export function PreRunReviewDialog({
  open,
  isVerifying,
  error,
  canViewNodeCpuUsage = false,
  nodeCpuUsageItems = [],
  isLoadingNodeCpuUsage = false,
  isNodeCpuUsageError = false,
  onOpenChange,
  onConfirm,
  onCloseAutoFocus,
  labels,
}: PreRunReviewDialogProps) {
  const { language, t } = useOptionalLanguage();
  const locale = language === 'ko' ? 'ko-KR' : 'en-US';
  const [mpiNodeRows, setMpiNodeRows] = useState<MpiNodeRow[]>(createInitialMpiNodeRows);
  const [showMpiValidationErrors, setShowMpiValidationErrors] = useState(false);
  const nextMpiRowIdRef = useRef(2);
  const wasOpenRef = useRef(open);
  const nodeCpuUsageByName = useMemo(
    () => new Map(
      canViewNodeCpuUsage && !isLoadingNodeCpuUsage && !isNodeCpuUsageError
        ? nodeCpuUsageItems.map(node => [node.node, node])
        : [],
    ),
    [canViewNodeCpuUsage, isLoadingNodeCpuUsage, isNodeCpuUsageError, nodeCpuUsageItems],
  );
  const capacityErrors = mpiNodeRows.map(row => getMpiSlotValidationError(
    row.slot,
    getManualMpiAvailableSlots(nodeCpuUsageByName.get(row.node)),
  ));
  const hasUnknownMpiCapacity = mpiNodeRows.some(row => (
    getManualMpiAvailableSlots(nodeCpuUsageByName.get(row.node)) === null
  ));
  const hasUnavailableMpiAllocation = hasUnknownMpiCapacity
    || capacityErrors.includes('exceeds-available-slots');
  const isRetryableCapacityError = error === t('simulation2.runReview.mpiCapacityCheckFailed');

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setMpiNodeRows(createInitialMpiNodeRows());
      setShowMpiValidationErrors(false);
      nextMpiRowIdRef.current = 2;
    }
    wasOpenRef.current = open;
  }, [open]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isVerifying || (error && !isRetryableCapacityError) || hasUnavailableMpiAllocation) return;

    if (mpiNodeRows.some(row => (
      getMpiSlotValidationError(
        row.slot,
        getManualMpiAvailableSlots(nodeCpuUsageByName.get(row.node)),
      ) !== null
    ))) {
      setShowMpiValidationErrors(true);
      return;
    }

    void onConfirm(mpiNodeRows.map(row => `${row.node}:${Number(row.slot)}`));
  };

  const addMpiNodeRow = () => {
    const availableNode = MPI_NODE_OPTIONS.find(
      node => !mpiNodeRows.some(row => row.node === node),
    );
    if (!availableNode) return;

    setMpiNodeRows(rows => [
      ...rows,
      { id: nextMpiRowIdRef.current++, node: availableNode, slot: '1' },
    ]);
  };

  const updateMpiNodeRow = (id: number, updates: Partial<Pick<MpiNodeRow, 'node' | 'slot'>>) => {
    setMpiNodeRows(rows => rows.map(row => (
      row.id === id ? { ...row, ...updates } : row
    )));
  };

  const removeMpiNodeRow = (id: number) => {
    setMpiNodeRows(rows => rows.length === 1 ? rows : rows.filter(row => row.id !== id));
  };

  return (
    <Dialog open={open} onOpenChange={openValue => !isVerifying && onOpenChange(openValue)}>
      <DialogContent
        className="max-h-[min(92dvh,38rem)] max-w-lg overflow-y-auto border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-0"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader className="border-b border-[var(--pfm-border,#d9e2ec)] px-5 pb-4 pt-5 text-left">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--pfm-radius-control,8px)] bg-[var(--pfm-primary-soft,#e7f1fb)] text-[var(--pfm-primary,#07539a)]">
              <ServerCog className="h-4 w-4" aria-hidden="true" />
            </span>
            <DialogTitle className="text-lg text-[var(--pfm-text,#132238)]">
              {labels?.title ?? t('simulation2.runReview.manualMpiTitle')}
            </DialogTitle>
          </div>
          <DialogDescription className="pt-1 text-sm leading-relaxed text-[var(--pfm-text-muted,#5d6b7c)]">
            {labels?.description ?? t('simulation2.runReview.manualMpiDescription')}
          </DialogDescription>
        </DialogHeader>

        <form noValidate onSubmit={handleSubmit}>
          <div className="space-y-4 px-5 py-4">
            <div className="flex items-center justify-between gap-3">
              <Label className="text-[var(--pfm-text,#132238)]">
                {t('simulation2.runReview.mpiNodes')}
              </Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-10 [@media(pointer:coarse)]:min-h-11"
                disabled={isVerifying || mpiNodeRows.length >= MPI_NODE_OPTIONS.length}
                onClick={addMpiNodeRow}
              >
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {t('simulation2.runReview.mpiNodeAdd')}
              </Button>
            </div>

            <div className="space-y-3">
              {mpiNodeRows.map((row, index) => {
                const availableCpuSlots = getManualMpiAvailableSlots(nodeCpuUsageByName.get(row.node));
                const slotValidationError = getMpiSlotValidationError(
                  row.slot,
                  availableCpuSlots,
                );
                const slotExceedsAvailableSlots = (
                  slotValidationError === 'exceeds-available-slots'
                );
                const slotCapacityUnavailable = slotValidationError === 'capacity-unavailable';
                const shouldShowSlotError = slotExceedsAvailableSlots || slotCapacityUnavailable
                  || (showMpiValidationErrors && slotValidationError === 'invalid');
                const slotErrorId = `run-job-mpi-slot-error-${row.id}`;

                return (
                  <div
                    key={row.id}
                    className="grid gap-3 rounded-[var(--pfm-radius-control,0.5rem)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-3 sm:grid-cols-[minmax(0,1fr)_minmax(7rem,0.55fr)_auto]"
                  >
                    <div className="space-y-1.5">
                      <Label htmlFor={`run-job-mpi-node-${row.id}`}>
                        {t('simulation2.runReview.mpiNode')}
                      </Label>
                      <Select
                        value={row.node}
                        disabled={isVerifying}
                        onValueChange={node => updateMpiNodeRow(row.id, { node })}
                      >
                        <SelectTrigger
                          id={`run-job-mpi-node-${row.id}`}
                          autoFocus={index === 0}
                          aria-describedby="run-job-mpi-nodes-help"
                          style={{ height: 'auto' }}
                          className="border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] [&>span:first-child]:flex [&>span:first-child]:w-full"
                        >
                          <SelectValue>
                            <NodeOptionLabel
                              node={row.node}
                              cpuUsagePercent={nodeCpuUsageByName.get(row.node)?.cpuUsagePercent}
                              availableCpuSlots={getManualMpiAvailableSlots(nodeCpuUsageByName.get(row.node)) ?? undefined}
                              availableSlotsLabel={t('simulation2.runReview.mpiNodeAvailableSlots')}
                              locale={locale}
                              showCpuUsage={canViewNodeCpuUsage}
                              isLoading={isLoadingNodeCpuUsage}
                              usageLabel={t('simulation2.runReview.mpiNodeCpuUsage')}
                              loadingLabel={t('simulation2.runReview.mpiNodeCpuUsageLoading')}
                              unavailableLabel={t('simulation2.runReview.mpiNodeCpuUsageUnavailable')}
                            />
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent className="min-w-[var(--radix-select-trigger-width)]">
                          {MPI_NODE_OPTIONS.map(node => (
                            <SelectItem
                              key={node}
                              value={node}
                              textValue={node}
                              className="pr-2 [&>span:last-child]:w-full"
                              disabled={mpiNodeRows.some(
                                otherRow => otherRow.id !== row.id && otherRow.node === node,
                              )}
                            >
                              <NodeOptionLabel
                                node={node}
                                cpuUsagePercent={nodeCpuUsageByName.get(node)?.cpuUsagePercent}
                                availableCpuSlots={getManualMpiAvailableSlots(nodeCpuUsageByName.get(node)) ?? undefined}
                                availableSlotsLabel={t('simulation2.runReview.mpiNodeAvailableSlots')}
                                locale={locale}
                                showCpuUsage={canViewNodeCpuUsage}
                                isLoading={isLoadingNodeCpuUsage}
                                usageLabel={t('simulation2.runReview.mpiNodeCpuUsage')}
                                loadingLabel={t('simulation2.runReview.mpiNodeCpuUsageLoading')}
                                unavailableLabel={t('simulation2.runReview.mpiNodeCpuUsageUnavailable')}
                              />
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor={`run-job-mpi-slot-${row.id}`}>
                        {t('simulation2.runReview.mpiSlot')}
                      </Label>
                      <Input
                        id={`run-job-mpi-slot-${row.id}`}
                        type="number"
                        min={1}
                        max={availableCpuSlots ?? undefined}
                        step={1}
                        inputMode="numeric"
                        value={row.slot}
                        disabled={isVerifying}
                        aria-invalid={shouldShowSlotError || undefined}
                        aria-describedby={shouldShowSlotError
                          ? slotErrorId
                          : undefined}
                        placeholder={t('simulation2.runReview.mpiSlotPlaceholder')}
                        className={shouldShowSlotError
                          ? 'border-[var(--pfm-status-danger,#b23b47)] bg-[var(--pfm-surface,#fff)] focus-visible:ring-[var(--pfm-status-danger,#b23b47)]'
                          : 'border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)]'}
                        onChange={event => updateMpiNodeRow(row.id, { slot: event.target.value })}
                      />
                      {shouldShowSlotError && (
                        <p
                          id={slotErrorId}
                          role="alert"
                          className="text-xs text-[var(--pfm-status-danger,#b23b47)]"
                        >
                          {slotCapacityUnavailable
                            ? t('simulation2.runReview.mpiSlotCapacityUnknown')
                            : slotExceedsAvailableSlots
                              ? t('simulation2.runReview.mpiSlotCapacityError').replace(
                                '{available}',
                                availableCpuSlots?.toLocaleString(locale) ?? '0',
                              )
                              : t('simulation2.runReview.mpiSlotError')}
                        </p>
                      )}
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="min-h-10 self-end [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11"
                      disabled={isVerifying || mpiNodeRows.length === 1}
                      aria-label={t('simulation2.runReview.mpiNodeRemove')}
                      onClick={() => removeMpiNodeRow(row.id)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                );
              })}
            </div>

            <p id="run-job-mpi-nodes-help" className="text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
              {isNodeCpuUsageError && canViewNodeCpuUsage
                ? t('simulation2.runReview.mpiNodeCpuUsageError')
                : isLoadingNodeCpuUsage && canViewNodeCpuUsage
                  ? t('simulation2.runReview.mpiNodeCpuUsageLoading')
                  : canViewNodeCpuUsage
                    ? t('simulation2.runReview.manualMpiUsageHelp')
                    : t('simulation2.runReview.manualMpiHelp')}
            </p>

            {hasUnavailableMpiAllocation && (
              <p
                id="run-job-mpi-capacity-error"
                role="alert"
                className="rounded-[var(--pfm-radius-control,0.5rem)] border border-[color:color-mix(in_srgb,var(--pfm-status-danger,#b23b47)_30%,transparent)] bg-[var(--pfm-status-danger-soft,#fff0f1)] px-3 py-2 text-sm font-medium text-[var(--pfm-status-danger,#b23b47)]"
              >
                {t(hasUnknownMpiCapacity
                  ? 'simulation2.runReview.mpiCapacityUnknown'
                  : 'simulation2.runReview.mpiCapacityUnavailable')}
              </p>
            )}

            {error && (
              <p role="alert" className="rounded-[var(--pfm-radius-control,0.5rem)] border border-[color:color-mix(in_srgb,var(--pfm-status-danger,#b23b47)_30%,transparent)] bg-[var(--pfm-status-danger-soft,#fff0f1)] px-3 py-2 text-sm text-[var(--pfm-status-danger,#b23b47)]">
                {error}
              </p>
            )}
          </div>

          <DialogFooter className="border-t border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] px-5 py-4 sm:justify-between">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={isVerifying}
              onClick={() => onOpenChange(false)}
            >
              {t('simulation2.runReview.cancel')}
            </Button>
            <Button
              type="submit"
              className="min-h-11 bg-[var(--pfm-primary,#07539a)] px-5 text-white hover:brightness-95"
              disabled={isVerifying || (!!error && !isRetryableCapacityError) || hasUnavailableMpiAllocation}
              aria-describedby={hasUnavailableMpiAllocation
                ? 'run-job-mpi-capacity-error'
                : undefined}
            >
              {isVerifying
                ? t('simulation2.runReview.verifying')
                : hasUnavailableMpiAllocation
                  ? t('simulation2.runReview.manualMpiUnavailable')
                : labels?.confirm ?? t('simulation2.runReview.manualMpiConfirm')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
