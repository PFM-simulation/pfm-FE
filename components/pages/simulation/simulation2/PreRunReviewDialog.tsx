'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
} from 'react';
import {
  BookOpenText,
  CheckCircle2,
  Database,
  FileCheck2,
  FlaskConical,
  Gauge,
  Plus,
  Trash2,
} from 'lucide-react';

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
import { Textarea } from '@/components/ui/textarea';
import type { NodeCpuUsageItem } from '@/lib/api/nodeMonitoring';

const MPI_NODE_OPTIONS = Array.from(
  { length: 30 },
  (_, index) => `i${String(index + 1).padStart(3, '0')}`,
);

interface MpiNodeRow {
  id: number;
  node: string;
  slot: string;
}

export interface PreRunJobMetadata {
  title: string;
  description: string | null;
  /** Lab TDB 목록에서 고른 exact 파일명. 미선택이면 null 이고 어댑터가 필드를 생략한다. */
  tdbFile: string | null;
  /** Lab MPI 노드/슬롯 지정. 비어 있으면 어댑터가 필드를 생략해 Lab 자동 배정을 따른다. */
  mpiNodes: string[];
}

interface PreRunReviewDialogProps {
  open: boolean;
  simulationTitle: string;
  simulationId: string | null;
  parameterCount: number;
  hasInputPreview: boolean;
  warningCount: number;
  isVerifying: boolean;
  error: string | null;
  thermodynamicDatabases?: string[];
  isLoadingThermodynamicDatabases?: boolean;
  thermodynamicDatabaseError?: string | null;
  canViewNodeCpuUsage?: boolean;
  nodeCpuUsageItems?: NodeCpuUsageItem[];
  isLoadingNodeCpuUsage?: boolean;
  isNodeCpuUsageError?: boolean;
  /**
   * 파라미터 편집 화면과 공유하는 TDB 선택값. 선택 상태는 상위가 소유하므로 이 dialog 를
   * 다시 열어도 앞서 고른 파일명이 유지된다. `null` 이면 선택 case 기본 TDB를 사용한다.
   */
  tdbFile?: string | null;
  onTdbFileChange?: (tdbFile: string | null) => void;
  onOpenChange: (open: boolean) => void;
  onConfirm: (metadata: PreRunJobMetadata) => void | Promise<void>;
  onCloseAutoFocus?: ComponentProps<typeof DialogContent>['onCloseAutoFocus'];
}

function isValidMpiSlot(value: string): boolean {
  const normalizedValue = value.trim();
  if (!/^\d+$/.test(normalizedValue)) return false;

  const slot = Number(normalizedValue);
  return Number.isSafeInteger(slot) && slot >= 1;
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
  locale,
  showCpuUsage,
  isLoading,
  usageLabel,
  loadingLabel,
  unavailableLabel,
}: {
  node: string;
  cpuUsagePercent: number | null | undefined;
  locale: string;
  showCpuUsage: boolean;
  isLoading: boolean;
  usageLabel: string;
  loadingLabel: string;
  unavailableLabel: string;
}) {
  const formattedUsage = formatNodeCpuUsage(cpuUsagePercent, locale);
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
  );
}

function ReviewRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof FlaskConical;
  label: string;
  value: string;
}) {
  return (
    <div className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2 gap-y-0.5 rounded-[var(--pfm-radius-control,0.5rem)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] px-3 py-2.5">
      <Icon className="mt-0.5 h-4 w-4 text-[var(--pfm-primary,#07539a)]" aria-hidden="true" />
      <div className="min-w-0">
        <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--pfm-text-muted,#5d6b7c)]">{label}</dt>
        <dd className="mt-0.5 break-words text-sm font-medium text-[var(--pfm-text,#132238)]">{value}</dd>
      </div>
    </div>
  );
}

export function PreRunReviewDialog({
  open,
  simulationTitle,
  simulationId,
  parameterCount,
  hasInputPreview,
  warningCount,
  isVerifying,
  error,
  thermodynamicDatabases = [],
  isLoadingThermodynamicDatabases = false,
  thermodynamicDatabaseError = null,
  canViewNodeCpuUsage = false,
  nodeCpuUsageItems = [],
  isLoadingNodeCpuUsage = false,
  isNodeCpuUsageError = false,
  tdbFile = null,
  onTdbFileChange,
  onOpenChange,
  onConfirm,
  onCloseAutoFocus,
}: PreRunReviewDialogProps) {
  const { language, t } = useOptionalLanguage();
  const locale = language === 'ko' ? 'ko-KR' : 'en-US';
  const [jobTitle, setJobTitle] = useState(() => simulationTitle.slice(0, 200));
  const [jobDescription, setJobDescription] = useState('');
  const [mpiNodeRows, setMpiNodeRows] = useState<MpiNodeRow[]>([]);
  const [showMpiValidationErrors, setShowMpiValidationErrors] = useState(false);
  const nextMpiRowIdRef = useRef(1);
  const wasOpenRef = useRef(open);
  const nodeCpuUsageByName = useMemo(
    () => new Map(nodeCpuUsageItems.map(node => [node.node, node.cpuUsagePercent])),
    [nodeCpuUsageItems],
  );

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setJobTitle(simulationTitle.slice(0, 200));
      setJobDescription('');
      setMpiNodeRows([]);
      setShowMpiValidationErrors(false);
      nextMpiRowIdRef.current = 1;
    }
    wasOpenRef.current = open;
  }, [open, simulationTitle]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isVerifying || error || !simulationId) return;

    if (mpiNodeRows.some(row => !isValidMpiSlot(row.slot))) {
      setShowMpiValidationErrors(true);
      return;
    }

    const title = (jobTitle.trim() || simulationTitle).slice(0, 200);
    const description = jobDescription.trim();
    void onConfirm({
      title,
      description: description || null,
      tdbFile,
      mpiNodes: mpiNodeRows.map(row => `${row.node}:${Number(row.slot)}`),
    });
  };

  const addMpiNodeRow = () => {
    const availableNode = MPI_NODE_OPTIONS.find(
      node => !mpiNodeRows.some(row => row.node === node),
    );
    if (!availableNode) return;

    setMpiNodeRows(rows => [
      ...rows,
      { id: nextMpiRowIdRef.current++, node: availableNode, slot: '' },
    ]);
  };

  const updateMpiNodeRow = (id: number, updates: Partial<Pick<MpiNodeRow, 'node' | 'slot'>>) => {
    setMpiNodeRows(rows => rows.map(row => (
      row.id === id ? { ...row, ...updates } : row
    )));
  };

  const removeMpiNodeRow = (id: number) => {
    setMpiNodeRows(rows => rows.filter(row => row.id !== id));
  };

  return (
    <Dialog open={open} onOpenChange={openValue => !isVerifying && onOpenChange(openValue)}>
      <DialogContent
        className="max-h-[min(92dvh,46rem)] max-w-xl overflow-y-auto border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-0"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader className="border-b border-[var(--pfm-border,#d9e2ec)] px-5 pb-4 pt-5 text-left">
          <div className="mb-2 inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--pfm-status-success-soft,#e7f6ef)] px-2.5 py-1 text-xs font-semibold text-[var(--pfm-status-success,#166a4f)]">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t('simulation2.runReview.ready')}
          </div>
          <DialogTitle className="text-xl text-[var(--pfm-text,#132238)]">
            {t('simulation2.runReview.title')}
          </DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-[var(--pfm-text-muted,#5d6b7c)]">
            {t('simulation2.runReview.description')}
          </DialogDescription>
        </DialogHeader>

        <form noValidate onSubmit={handleSubmit}>
          <div className="space-y-4 px-5 py-4">
            <section
              aria-labelledby="run-job-metadata-title"
              className="rounded-[var(--pfm-radius-panel,0.75rem)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-4"
            >
              <div className="flex items-start gap-2.5">
                <BookOpenText
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--pfm-primary,#07539a)]"
                  aria-hidden="true"
                />
                <div>
                  <h3
                    id="run-job-metadata-title"
                    className="text-sm font-semibold text-[var(--pfm-text,#132238)]"
                  >
                    {t('simulation2.runReview.jobMetadata')}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--pfm-text-muted,#5d6b7c)]">
                    {t('simulation2.runReview.jobMetadataHelp')}
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="run-job-title" className="text-[var(--pfm-text,#132238)]">
                    {t('simulation2.runReview.jobTitle')}
                  </Label>
                  <Input
                    id="run-job-title"
                    value={jobTitle}
                    maxLength={200}
                    autoFocus
                    disabled={isVerifying}
                    aria-describedby="run-job-title-help"
                    placeholder={t('simulation2.runReview.jobTitlePlaceholder')}
                    className="border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)]"
                    onChange={(event) => setJobTitle(event.target.value)}
                  />
                  <p id="run-job-title-help" className="text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
                    {t('simulation2.runReview.jobTitleHelp')}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="run-job-description" className="text-[var(--pfm-text,#132238)]">
                    {t('simulation2.runReview.jobDescription')}
                    <span className="ml-1 text-xs font-normal text-[var(--pfm-text-muted,#5d6b7c)]">
                      {t('simulation2.runReview.optional')}
                    </span>
                  </Label>
                  <Textarea
                    id="run-job-description"
                    value={jobDescription}
                    maxLength={2000}
                    rows={3}
                    disabled={isVerifying}
                    aria-describedby="run-job-description-help"
                    placeholder={t('simulation2.runReview.jobDescriptionPlaceholder')}
                    className="resize-y border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)]"
                    onChange={(event) => setJobDescription(event.target.value)}
                  />
                  <p id="run-job-description-help" className="text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
                    {t('simulation2.runReview.jobDescriptionHelp')}
                  </p>
                </div>
              </div>
            </section>

            <section
              aria-labelledby="run-job-resources-title"
              className="rounded-[var(--pfm-radius-panel,0.75rem)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-4"
            >
              <div className="flex items-start gap-2.5">
                <Database
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--pfm-primary,#07539a)]"
                  aria-hidden="true"
                />
                <div>
                  <h3
                    id="run-job-resources-title"
                    className="text-sm font-semibold text-[var(--pfm-text,#132238)]"
                  >
                    {t('simulation2.runReview.resources')}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--pfm-text-muted,#5d6b7c)]">
                    {t('simulation2.runReview.resourcesHelp')}
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="run-job-tdb-file" className="text-[var(--pfm-text,#132238)]">
                    {t('simulation2.runReview.tdbFile')}
                    <span className="ml-1 text-xs font-normal text-[var(--pfm-text-muted,#5d6b7c)]">
                      {t('simulation2.runReview.optional')}
                    </span>
                  </Label>
                  <select
                    id="run-job-tdb-file"
                    value={tdbFile ?? ''}
                    disabled={isVerifying || isLoadingThermodynamicDatabases}
                    aria-describedby="run-job-tdb-file-help"
                    className="flex h-10 w-full rounded-[var(--pfm-radius-control,0.5rem)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                    onChange={(event) => onTdbFileChange?.(event.target.value || null)}
                  >
                    <option value="">{t('simulation2.runReview.tdbFileDefault')}</option>
                    {thermodynamicDatabases.map(fileName => (
                      <option key={fileName} value={fileName}>{fileName}</option>
                    ))}
                  </select>
                  <p id="run-job-tdb-file-help" className="text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
                    {thermodynamicDatabaseError
                      ? thermodynamicDatabaseError
                      : isLoadingThermodynamicDatabases
                        ? t('simulation2.runReview.tdbFileLoading')
                        : t('simulation2.runReview.tdbFileHelp')}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <Label className="text-[var(--pfm-text,#132238)]">
                      {t('simulation2.runReview.mpiNodes')}
                      <span className="ml-1 text-xs font-normal text-[var(--pfm-text-muted,#5d6b7c)]">
                        {t('simulation2.runReview.optional')}
                      </span>
                    </Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isVerifying || mpiNodeRows.length >= MPI_NODE_OPTIONS.length}
                      onClick={addMpiNodeRow}
                    >
                      <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                      {t('simulation2.runReview.mpiNodeAdd')}
                    </Button>
                  </div>

                  {mpiNodeRows.map((row) => {
                    const slotIsInvalid = !isValidMpiSlot(row.slot);
                    const slotErrorId = `run-job-mpi-slot-error-${row.id}`;

                    return (
                      <div
                        key={row.id}
                        className="grid gap-3 rounded-[var(--pfm-radius-control,0.5rem)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-3 sm:grid-cols-[minmax(0,1fr)_minmax(7rem,0.55fr)_auto]"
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
                              aria-describedby="run-job-mpi-nodes-help"
                              className="border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] [&>span:first-child]:flex [&>span:first-child]:w-full"
                            >
                              <SelectValue>
                                <NodeOptionLabel
                                  node={row.node}
                                  cpuUsagePercent={nodeCpuUsageByName.get(row.node)}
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
                                    cpuUsagePercent={nodeCpuUsageByName.get(node)}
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
                            step={1}
                            inputMode="numeric"
                            value={row.slot}
                            disabled={isVerifying}
                            aria-invalid={showMpiValidationErrors && slotIsInvalid}
                            aria-describedby={showMpiValidationErrors && slotIsInvalid ? slotErrorId : undefined}
                            placeholder={t('simulation2.runReview.mpiSlotPlaceholder')}
                            className="border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)]"
                            onChange={event => updateMpiNodeRow(row.id, { slot: event.target.value })}
                          />
                          {showMpiValidationErrors && slotIsInvalid && (
                            <p
                              id={slotErrorId}
                              role="alert"
                              className="text-xs text-[var(--pfm-status-danger,#b23b47)]"
                            >
                              {t('simulation2.runReview.mpiSlotError')}
                            </p>
                          )}
                        </div>

                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="self-end"
                          disabled={isVerifying}
                          aria-label={t('simulation2.runReview.mpiNodeRemove')}
                          onClick={() => removeMpiNodeRow(row.id)}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    );
                  })}

                  <p id="run-job-mpi-nodes-help" className="text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
                    {isNodeCpuUsageError && canViewNodeCpuUsage
                      ? t('simulation2.runReview.mpiNodeCpuUsageError')
                      : isLoadingNodeCpuUsage && canViewNodeCpuUsage
                        ? t('simulation2.runReview.mpiNodeCpuUsageLoading')
                        : canViewNodeCpuUsage
                          ? t('simulation2.runReview.mpiNodesUsageHelp')
                          : t('simulation2.runReview.mpiNodesHelp')}
                  </p>
                </div>
              </div>
            </section>

            <dl className="grid gap-2 sm:grid-cols-3">
              <ReviewRow
                icon={FlaskConical}
                label={t('simulation2.runReview.simulation')}
                value={`${simulationTitle}${simulationId ? ` · ${simulationId}` : ''}`}
              />
              <ReviewRow
                icon={Gauge}
                label={t('simulation2.runReview.parameters')}
                value={`${parameterCount}${warningCount > 0 ? ` · ${warningCount} warning${warningCount === 1 ? '' : 's'}` : ''}`}
              />
              <ReviewRow
                icon={FileCheck2}
                label={t('simulation2.runReview.input')}
                value={hasInputPreview
                  ? t('simulation2.runReview.inputAvailable')
                  : t('simulation2.runReview.inputUnavailable')}
              />
            </dl>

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
              disabled={isVerifying || !!error || !simulationId}
            >
              {isVerifying ? t('simulation2.runReview.verifying') : t('simulation2.runReview.confirm')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
