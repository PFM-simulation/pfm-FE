'use client';

import { useId, type ReactNode } from 'react';
import {
  AlertCircle,
  Download,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
} from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  formatBytes,
  formatDate,
  formatNullableNumber,
  formatUnknown,
} from '@/components/pages/admin/adminFormatters';
import {
  AdminErrorDescription,
  CopyableText,
  StatusBadge,
} from '@/components/pages/admin/adminSharedPresenters';
import type {
  ResultDetail,
  ResultFieldFile,
  ResultFieldFilesResponse,
  ResultFieldsResponse,
  ResultFieldSummary,
  ResultFileSummary,
  ResultSummary,
  VisualizationDetail,
} from '@/lib/api/admin';
import {
  normalizeApiError,
  type NormalizedApiError,
} from '@/lib/api/errors';
import { isVisualizationControllable } from '@/lib/api/visualizations';
import { VISUALIZATION_VIEW_ANGLES } from '@/components/simulation/viewer/visualizationConstants';
import { cn } from '@/lib/utils';

interface ListState<T> {
  data?: { items: T[] };
  error: unknown;
  isError: boolean;
  isFetching: boolean;
  isLoading: boolean;
}

interface DetailState<T> {
  data?: T;
  error: unknown;
  isError: boolean;
  isLoading: boolean;
}

interface FetchState<T> {
  data?: T | null;
  error: unknown;
  isError: boolean;
  isFetching: boolean;
}

interface MutationState {
  error: unknown;
  isError: boolean;
  isPending: boolean;
}

interface FieldFileFilterValues {
  page: string;
  size: string;
  timestep: string;
  fromTimestep: string;
  toTimestep: string;
}

interface VisualizationCreateFormValues {
  field: string;
  colormap: string;
  viewAngle: string;
}

interface VisualizationControlFormValues {
  field: string;
  colormap: string;
  viewAngle: string;
  timestep: string;
  deltaAzimuth: string;
  deltaElevation: string;
  zoom: string;
  panX: string;
  panY: string;
  reset: boolean;
}

interface ScreenshotFormValues {
  width: string;
  height: string;
  transparent: boolean;
}

interface FieldValidationState {
  invalid: boolean;
  messages: string[];
}

interface FieldValidationBinding {
  id: string;
  messageId: string;
  validation: FieldValidationState;
}

function matchesValidationField(candidate: string, field: string): boolean {
  const normalizedCandidate = candidate.trim();
  return (
    normalizedCandidate === field
    || normalizedCandidate.endsWith(`.${field}`)
  );
}

function getFieldValidation(
  normalized: NormalizedApiError | null,
  field: string,
): FieldValidationState {
  if (!normalized || normalized.category !== 'validation') {
    return { invalid: false, messages: [] };
  }

  const validationErrors = normalized.validationErrors.filter(item => (
    matchesValidationField(item.field, field)
  ));
  const invalid = (
    normalized.invalidFields.some(candidate => matchesValidationField(candidate, field))
    || validationErrors.length > 0
  );
  const messages = Array.from(new Set(
    validationErrors
      .map(item => item.message.trim())
      .filter(Boolean),
  ));

  if (invalid && messages.length === 0) {
    messages.push(normalized.userMessage);
  }

  return { invalid, messages };
}

function FieldValidationMessages({
  binding,
}: {
  binding: FieldValidationBinding;
}) {
  if (binding.validation.messages.length === 0) return null;

  return (
    <div
      id={binding.messageId}
      role="alert"
      className="space-y-1 text-xs text-destructive"
    >
      {binding.validation.messages.map(message => (
        <p key={message}>{message}</p>
      ))}
    </div>
  );
}

interface AdminSimulationResultsPanelProps {
  closeVisualization: MutationState;
  createVisualization: MutationState;
  downloadResultFile: MutationState;
  fallbackFieldNames: string[];
  fieldFileFilters: FieldFileFilterValues;
  fieldFiles: FetchState<ResultFieldFilesResponse>;
  resultFields: FetchState<ResultFieldsResponse>;
  resultFieldItems: ResultFieldSummary[];
  results: ListState<ResultSummary>;
  screenshot: MutationState;
  screenshotForm: ScreenshotFormValues;
  selectedFieldName: string;
  selectedResult: DetailState<ResultDetail>;
  selectedResultId: string;
  selectedResultStatus?: string | null;
  selectedResultSummary?: ResultDetail['summary'] | null;
  selectedVisualization: DetailState<VisualizationDetail>;
  selectedVisualizationId: string;
  updateVisualization: MutationState;
  visualizationControlForm: VisualizationControlFormValues;
  visualizationCreateForm: VisualizationCreateFormValues;
  visualizationCreateIsUncertain: boolean;
  visualizationIsActive: boolean;
  onApplyVisualizationControls: () => void;
  onCloseVisualization: (visualizationId: string) => void;
  onCreateVisualization: () => void;
  onDownloadResultFile: (
    resultId: string,
    fileId: string,
    fallbackFilename: string,
  ) => void;
  onDownloadScreenshot: () => void;
  onFieldFileFiltersChange: (filters: FieldFileFilterValues) => void;
  onLoadFieldFiles: (
    fieldName: string,
    overrides?: Partial<FieldFileFilterValues>,
  ) => void;
  onLoadFields: () => void;
  onRefreshResults: () => void;
  onRefreshVisualization: () => void;
  onScreenshotFormChange: (form: ScreenshotFormValues) => void;
  onSelectResult: (resultId: string) => void;
  onVisualizationControlFormChange: (form: VisualizationControlFormValues) => void;
  onVisualizationCreateFormChange: (form: VisualizationCreateFormValues) => void;
}

function DetailItem({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      <div className="break-words text-sm">{value || '-'}</div>
    </div>
  );
}

export function VisualizationCreateRetryDialog({
  isPending,
  open,
  resultId,
  onConfirm,
  onOpenChange,
}: {
  isPending: boolean;
  open: boolean;
  resultId: string | null;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Retry visualization creation?</AlertDialogTitle>
          <AlertDialogDescription>
            The previous create response for result {resultId || 'unknown'} was not received.
            That request may already have created an upstream session, so resending it can
            create a duplicate. Retry only after accepting this risk.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Keep result uncertain</AlertDialogCancel>
          <AlertDialogAction
            disabled={!resultId || isPending}
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
          >
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Retry create
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function AdminSimulationResultsPanel({
  closeVisualization,
  createVisualization,
  downloadResultFile,
  fallbackFieldNames,
  fieldFileFilters,
  fieldFiles,
  resultFields,
  resultFieldItems,
  results,
  screenshot,
  screenshotForm,
  selectedFieldName,
  selectedResult,
  selectedResultId,
  selectedResultStatus,
  selectedResultSummary,
  selectedVisualization,
  selectedVisualizationId,
  updateVisualization,
  visualizationControlForm,
  visualizationCreateForm,
  visualizationCreateIsUncertain,
  visualizationIsActive,
  onApplyVisualizationControls,
  onCloseVisualization,
  onCreateVisualization,
  onDownloadResultFile,
  onDownloadScreenshot,
  onFieldFileFiltersChange,
  onLoadFieldFiles,
  onLoadFields,
  onRefreshResults,
  onRefreshVisualization,
  onScreenshotFormChange,
  onSelectResult,
  onVisualizationControlFormChange,
  onVisualizationCreateFormChange,
}: AdminSimulationResultsPanelProps) {
  const validationIdPrefix = useId();
  const fieldFilesData = fieldFiles.data ?? null;
  const visualizationDetail = selectedVisualization.data;
  const visualizationIsControllable = isVisualizationControllable(
    visualizationDetail?.status,
  );
  const visualizationError =
    (!visualizationCreateIsUncertain ? createVisualization.error : null)
    || selectedVisualization.error
    || updateVisualization.error
    || closeVisualization.error
    || screenshot.error;
  const isVisualizationError =
    (!visualizationCreateIsUncertain && createVisualization.isError)
    || selectedVisualization.isError
    || updateVisualization.isError
    || closeVisualization.isError
    || screenshot.isError;
  const isCreateDisabled =
    createVisualization.isPending
    || !visualizationCreateForm.field.trim()
    || !visualizationCreateForm.colormap.trim()
    || !visualizationCreateForm.viewAngle.trim();
  const createValidationError = createVisualization.isError
    ? normalizeApiError(createVisualization.error)
    : null;
  const controlValidationError = updateVisualization.isError
    ? normalizeApiError(updateVisualization.error)
    : null;
  const screenshotValidationError = screenshot.isError
    ? normalizeApiError(screenshot.error)
    : null;
  const bindValidation = (
    scope: 'create' | 'control' | 'screenshot',
    field: string,
    normalized: NormalizedApiError | null,
  ): FieldValidationBinding => ({
    id: `${validationIdPrefix}-${scope}-${field}`,
    messageId: `${validationIdPrefix}-${scope}-${field}-error`,
    validation: getFieldValidation(normalized, field),
  });
  const createFieldBinding = bindValidation('create', 'field', createValidationError);
  const createColormapBinding = bindValidation('create', 'colormap', createValidationError);
  const createViewAngleBinding = bindValidation('create', 'viewAngle', createValidationError);
  const controlFieldBinding = bindValidation('control', 'field', controlValidationError);
  const controlColormapBinding = bindValidation('control', 'colormap', controlValidationError);
  const controlTimestepBinding = bindValidation('control', 'timestep', controlValidationError);
  const controlDeltaAzimuthBinding = bindValidation(
    'control',
    'deltaAzimuth',
    controlValidationError,
  );
  const controlDeltaElevationBinding = bindValidation(
    'control',
    'deltaElevation',
    controlValidationError,
  );
  const controlZoomBinding = bindValidation('control', 'zoom', controlValidationError);
  const controlPanXBinding = bindValidation('control', 'panX', controlValidationError);
  const controlPanYBinding = bindValidation('control', 'panY', controlValidationError);
  const controlResetBinding = bindValidation('control', 'reset', controlValidationError);
  const screenshotWidthBinding = bindValidation(
    'screenshot',
    'width',
    screenshotValidationError,
  );
  const screenshotHeightBinding = bindValidation(
    'screenshot',
    'height',
    screenshotValidationError,
  );

  return (
    <div className="space-y-4 rounded-md border p-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="font-medium">Results</p>
          <p className="text-sm text-muted-foreground">
            Result list and detail use backend result metadata. Field catalogs are manual.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={results.isFetching}
          onClick={onRefreshResults}
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh Results
        </Button>
      </div>

      {results.isError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Result list failed</AlertTitle>
          <AdminErrorDescription error={results.error} />
        </Alert>
      )}

      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Result ID</TableHead>
              <TableHead>Job ID</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Created</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {results.isLoading ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-muted-foreground">
                  Loading results...
                </TableCell>
              </TableRow>
            ) : results.data?.items.length ? (
              results.data.items.map((result) => {
                const isSelected = selectedResultId === result.resultId;
                return (
                  <TableRow
                    key={result.resultId}
                    className={`cursor-pointer ${isSelected ? 'bg-muted/70' : ''}`}
                    onClick={() => onSelectResult(result.resultId)}
                  >
                    <TableCell className="max-w-[220px]">
                      <CopyableText value={result.resultId} className="truncate" buttonLabel="Copy result ID" />
                    </TableCell>
                    <TableCell className="max-w-[220px]">
                      <CopyableText value={result.jobId} className="truncate" buttonLabel="Copy job ID" />
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={result.status} />
                    </TableCell>
                    <TableCell>{formatDate(result.createdAt)}</TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-muted-foreground">
                  No results for this simulation.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {selectedResultId ? (
        <div className="space-y-4 rounded-md border bg-muted/20 p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="font-medium">Result Detail</p>
              <CopyableText
                value={selectedResultId}
                className="text-muted-foreground"
                buttonLabel="Copy result ID"
              />
            </div>
            {selectedResultStatus && (
              <StatusBadge status={selectedResultStatus} />
            )}
          </div>

          {selectedResult.isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading result detail...
            </div>
          ) : selectedResult.isError ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Result detail failed</AlertTitle>
              <AdminErrorDescription error={selectedResult.error} />
            </Alert>
          ) : selectedResult.data ? (
            <>
              {visualizationIsActive && visualizationDetail && (
                <Alert>
                  <ImageIcon className="h-4 w-4" />
                  <AlertTitle>Active visualization session</AlertTitle>
                  <AlertDescription className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <span>Session</span>
                      <CopyableText value={visualizationDetail.visualizationId} buttonLabel="Copy visualization ID" />
                      <span>is</span>
                      <StatusBadge status={visualizationDetail.status} />.
                    </div>
                    <p>Close it from this screen when operational review is done.</p>
                  </AlertDescription>
                </Alert>
              )}

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <DetailItem label="Completed At" value={formatDate(selectedResult.data.completedAt)} />
                <DetailItem label="Upstream State" value={formatUnknown(selectedResultSummary?.upstreamState)} />
                <DetailItem label="Job Status" value={formatUnknown(selectedResultSummary?.jobStatus)} />
                <DetailItem label="Simulation Status" value={formatUnknown(selectedResultSummary?.simulationStatus)} />
                <DetailItem label="Fields" value={formatUnknown(selectedResultSummary?.fields)} />
                <DetailItem label="Total Files" value={formatUnknown(selectedResultSummary?.totalFiles)} />
                <DetailItem label="Total Size" value={formatBytes(selectedResultSummary?.totalSizeBytes as number | null | undefined)} />
                <DetailItem label="Current Timestep" value={formatUnknown(selectedResultSummary?.currentTimestep)} />
                <DetailItem label="Current Temperature" value={formatUnknown(selectedResultSummary?.currentTemperature)} />
                <DetailItem label="Solid Fraction" value={formatUnknown(selectedResultSummary?.solidFraction)} />
                <DetailItem label="Walltime" value={formatUnknown(selectedResultSummary?.walltime)} />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium uppercase text-muted-foreground">Basic Files</p>
                <div className="overflow-x-auto rounded-md border bg-background">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Download</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedResult.data.files.length ? (
                        selectedResult.data.files.map((file: ResultFileSummary) => (
                          <TableRow key={file.fileId}>
                            <TableCell>{file.name}</TableCell>
                            <TableCell>{file.type}</TableCell>
                            <TableCell>
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={downloadResultFile.isPending}
                                onClick={() => onDownloadResultFile(
                                  selectedResultId,
                                  file.fileId,
                                  file.name,
                                )}
                              >
                                <Download className="mr-2 h-4 w-4" />
                                Download
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={3} className="text-center text-muted-foreground">
                            No basic files.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>

              <div className="space-y-2">
                <details className="rounded-md border bg-background p-3">
                  <summary className="cursor-pointer font-medium">Log excerpt</summary>
                  <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap text-xs">
                    {formatUnknown(selectedResultSummary?.logExcerpt)}
                  </pre>
                </details>
                <details className="rounded-md border bg-background p-3">
                  <summary className="cursor-pointer font-medium">BASIC.DAT excerpt</summary>
                  <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap text-xs">
                    {formatUnknown(selectedResultSummary?.basicExcerpt)}
                  </pre>
                </details>
              </div>

              <div className="space-y-3 rounded-md border bg-background p-3">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="font-medium">Fields and Files</p>
                    <p className="text-sm text-muted-foreground">
                      Field catalog and file pages are only loaded by explicit actions.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={resultFields.isFetching}
                    onClick={onLoadFields}
                  >
                    {resultFields.isFetching ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="mr-2 h-4 w-4" />
                    )}
                    Load Fields
                  </Button>
                </div>

                {resultFields.isError && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Field list failed</AlertTitle>
                    <AdminErrorDescription error={resultFields.error} />
                  </Alert>
                )}
                {fieldFiles.isError && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Field files failed</AlertTitle>
                    <AdminErrorDescription error={fieldFiles.error} />
                  </Alert>
                )}
                {downloadResultFile.isError && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Download failed</AlertTitle>
                    <AdminErrorDescription error={downloadResultFile.error} />
                  </Alert>
                )}

                {!resultFields.data && fallbackFieldNames.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {fallbackFieldNames.map((field) => (
                      <Badge key={field} variant="outline">{field}</Badge>
                    ))}
                  </div>
                )}

                {resultFields.data && (
                  <div className="overflow-x-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Field</TableHead>
                          <TableHead>Files</TableHead>
                          <TableHead>First</TableHead>
                          <TableHead>Last</TableHead>
                          <TableHead>Size</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {resultFieldItems.length ? (
                          resultFieldItems.map((field: ResultFieldSummary) => (
                            <TableRow key={field.fieldName}>
                              <TableCell className="font-mono text-xs">{field.fieldName}</TableCell>
                              <TableCell>{field.cachedFileCount}</TableCell>
                              <TableCell>{formatNullableNumber(field.firstTimestep)}</TableCell>
                              <TableCell>{formatNullableNumber(field.lastTimestep)}</TableCell>
                              <TableCell>{formatBytes(field.totalSizeBytes)}</TableCell>
                              <TableCell>{field.catalogStatus}</TableCell>
                              <TableCell>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={fieldFiles.isFetching}
                                  onClick={() => onLoadFieldFiles(field.fieldName, { page: '1' })}
                                >
                                  Load Files
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))
                        ) : (
                          <TableRow>
                            <TableCell colSpan={7} className="text-center text-muted-foreground">
                              No fields returned.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                )}

                <div className="grid gap-3 md:grid-cols-5">
                  <div className="space-y-2">
                    <Label>Page</Label>
                    <Input
                      value={fieldFileFilters.page}
                      onChange={(event) => onFieldFileFiltersChange({
                        ...fieldFileFilters,
                        page: event.target.value,
                      })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Size</Label>
                    <Input
                      value={fieldFileFilters.size}
                      onChange={(event) => onFieldFileFiltersChange({
                        ...fieldFileFilters,
                        size: event.target.value,
                      })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Timestep</Label>
                    <Input
                      value={fieldFileFilters.timestep}
                      onChange={(event) => onFieldFileFiltersChange({
                        ...fieldFileFilters,
                        timestep: event.target.value,
                      })}
                      placeholder="optional"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>From</Label>
                    <Input
                      value={fieldFileFilters.fromTimestep}
                      onChange={(event) => onFieldFileFiltersChange({
                        ...fieldFileFilters,
                        fromTimestep: event.target.value,
                      })}
                      placeholder="optional"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>To</Label>
                    <Input
                      value={fieldFileFilters.toTimestep}
                      onChange={(event) => onFieldFileFiltersChange({
                        ...fieldFileFilters,
                        toTimestep: event.target.value,
                      })}
                      placeholder="optional"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!selectedFieldName || fieldFiles.isFetching}
                    onClick={() => selectedFieldName && onLoadFieldFiles(selectedFieldName)}
                  >
                    {fieldFiles.isFetching && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Reload Selected Field Files
                  </Button>
                  {selectedFieldName && (
                    <Badge variant="secondary">Selected field: {selectedFieldName}</Badge>
                  )}
                </div>

                {fieldFilesData && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      <span>Total {fieldFilesData.total}</span>
                      <span>Page {fieldFilesData.page}</span>
                      <span>Status {fieldFilesData.catalogStatus}</span>
                    </div>
                    <div className="overflow-x-auto rounded-md border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>File ID</TableHead>
                            <TableHead>Name</TableHead>
                            <TableHead>Timestep</TableHead>
                            <TableHead>Size</TableHead>
                            <TableHead>Download</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {fieldFilesData.items.length ? (
                            fieldFilesData.items.map((file: ResultFieldFile) => (
                              <TableRow key={file.fileId}>
                                <TableCell className="max-w-[180px] truncate font-mono text-xs">
                                  {file.fileId}
                                </TableCell>
                                <TableCell>{file.name}</TableCell>
                                <TableCell>{formatNullableNumber(file.timestep)}</TableCell>
                                <TableCell>{formatBytes(file.sizeBytes)}</TableCell>
                                <TableCell>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={downloadResultFile.isPending}
                                    onClick={() => onDownloadResultFile(
                                      selectedResultId,
                                      file.fileId,
                                      file.name,
                                    )}
                                  >
                                    <Download className="mr-2 h-4 w-4" />
                                    Download
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))
                          ) : (
                            <TableRow>
                              <TableCell colSpan={5} className="text-center text-muted-foreground">
                                No files returned.
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={fieldFilesData.page <= 1 || fieldFiles.isFetching}
                        onClick={() => onLoadFieldFiles(fieldFilesData.fieldName, {
                          page: String(fieldFilesData.page - 1),
                        })}
                      >
                        Previous Files
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!fieldFilesData.hasNext || fieldFiles.isFetching}
                        onClick={() => onLoadFieldFiles(fieldFilesData.fieldName, {
                          page: String(fieldFilesData.page + 1),
                        })}
                      >
                        Next Files
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-3 rounded-md border bg-background p-3">
                <div>
                  <p className="font-medium">Visualization</p>
                  <p className="text-sm text-muted-foreground">
                    Session metadata is shown for diagnostics. Interactive rendering uses the VTK.js result viewer.
                  </p>
                </div>

                {isVisualizationError && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Visualization operation failed</AlertTitle>
                    <AdminErrorDescription error={visualizationError} />
                  </Alert>
                )}

                {visualizationCreateIsUncertain && (
                  <Alert>
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Result uncertain</AlertTitle>
                    <AlertDescription>
                      The previous visualization create response was not received. A session may
                      already exist for this result. Creating again requires explicit confirmation
                      because it may duplicate the upstream resource.
                    </AlertDescription>
                  </Alert>
                )}

                <div className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto]">
                  <div className="space-y-2">
                    <Label htmlFor={createFieldBinding.id}>Field</Label>
                    <Input
                      id={createFieldBinding.id}
                      value={visualizationCreateForm.field}
                      onChange={(event) => onVisualizationCreateFormChange({
                        ...visualizationCreateForm,
                        field: event.target.value,
                      })}
                      placeholder={fallbackFieldNames[0] || 'TEMP'}
                      aria-invalid={createFieldBinding.validation.invalid || undefined}
                      aria-describedby={
                        createFieldBinding.validation.messages.length > 0
                          ? createFieldBinding.messageId
                          : undefined
                      }
                      className={cn(
                        createFieldBinding.validation.invalid
                        && 'border-destructive focus-visible:ring-destructive',
                      )}
                    />
                    <FieldValidationMessages binding={createFieldBinding} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={createColormapBinding.id}>Colormap</Label>
                    <Input
                      id={createColormapBinding.id}
                      value={visualizationCreateForm.colormap}
                      onChange={(event) => onVisualizationCreateFormChange({
                        ...visualizationCreateForm,
                        colormap: event.target.value,
                      })}
                      aria-invalid={createColormapBinding.validation.invalid || undefined}
                      aria-describedby={
                        createColormapBinding.validation.messages.length > 0
                          ? createColormapBinding.messageId
                          : undefined
                      }
                      className={cn(
                        createColormapBinding.validation.invalid
                        && 'border-destructive focus-visible:ring-destructive',
                      )}
                    />
                    <FieldValidationMessages binding={createColormapBinding} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={createViewAngleBinding.id}>View Angle</Label>
                    <Input
                      id={createViewAngleBinding.id}
                      value={visualizationCreateForm.viewAngle}
                      onChange={(event) => onVisualizationCreateFormChange({
                        ...visualizationCreateForm,
                        viewAngle: event.target.value,
                      })}
                      aria-invalid={createViewAngleBinding.validation.invalid || undefined}
                      aria-describedby={
                        createViewAngleBinding.validation.messages.length > 0
                          ? createViewAngleBinding.messageId
                          : undefined
                      }
                      className={cn(
                        createViewAngleBinding.validation.invalid
                        && 'border-destructive focus-visible:ring-destructive',
                      )}
                    />
                    <FieldValidationMessages binding={createViewAngleBinding} />
                  </div>
                  <div className="flex items-end">
                    <Button
                      disabled={isCreateDisabled}
                      onClick={onCreateVisualization}
                    >
                      {createVisualization.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      {visualizationCreateIsUncertain ? 'Review retry' : 'Create'}
                    </Button>
                  </div>
                </div>

                {selectedVisualizationId ? (
                  <div className="space-y-4 rounded-md border p-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="font-medium">Session</p>
                        <CopyableText
                          value={selectedVisualizationId}
                          className="text-muted-foreground"
                          buttonLabel="Copy visualization ID"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={onRefreshVisualization}
                        >
                          <RefreshCw className="mr-2 h-4 w-4" />
                          Refresh
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={
                            closeVisualization.isPending
                            || !visualizationIsControllable
                          }
                          onClick={() => onCloseVisualization(selectedVisualizationId)}
                        >
                          Close
                        </Button>
                      </div>
                    </div>

                    {selectedVisualization.isLoading ? (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading visualization...
                      </div>
                    ) : visualizationDetail ? (
                      <>
                        {visualizationDetail.status === 'failed' && visualizationDetail.errorMessage && (
                          <Alert variant="destructive">
                            <AlertCircle className="h-4 w-4" />
                            <AlertTitle>Visualization session failed</AlertTitle>
                            <AlertDescription>
                              {visualizationDetail.errorMessage}
                            </AlertDescription>
                          </Alert>
                        )}
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          <DetailItem label="Status" value={<StatusBadge status={visualizationDetail.status} />} />
                          <DetailItem label="Fields Available" value={formatUnknown(visualizationDetail.fieldsAvailable)} />
                          <DetailItem label="Current Timestep" value={formatNullableNumber(visualizationDetail.currentTimestep)} />
                          <DetailItem label="Total Timesteps" value={formatNullableNumber(visualizationDetail.totalTimesteps)} />
                        </div>

                        <div className="grid gap-3 md:grid-cols-3">
                          <div className="space-y-2">
                            <Label htmlFor={controlFieldBinding.id}>Field</Label>
                            <Input
                              id={controlFieldBinding.id}
                              disabled={!visualizationIsControllable}
                              value={visualizationControlForm.field}
                              onChange={(event) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                field: event.target.value,
                              })}
                              placeholder="unchanged"
                              aria-invalid={controlFieldBinding.validation.invalid || undefined}
                              aria-describedby={
                                controlFieldBinding.validation.messages.length > 0
                                  ? controlFieldBinding.messageId
                                  : undefined
                              }
                              className={cn(
                                controlFieldBinding.validation.invalid
                                && 'border-destructive focus-visible:ring-destructive',
                              )}
                            />
                            <FieldValidationMessages binding={controlFieldBinding} />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={controlColormapBinding.id}>Colormap</Label>
                            <Input
                              id={controlColormapBinding.id}
                              disabled={!visualizationIsControllable}
                              value={visualizationControlForm.colormap}
                              onChange={(event) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                colormap: event.target.value,
                              })}
                              placeholder="unchanged"
                              aria-invalid={controlColormapBinding.validation.invalid || undefined}
                              aria-describedby={
                                controlColormapBinding.validation.messages.length > 0
                                  ? controlColormapBinding.messageId
                                  : undefined
                              }
                              className={cn(
                                controlColormapBinding.validation.invalid
                                && 'border-destructive focus-visible:ring-destructive',
                              )}
                            />
                            <FieldValidationMessages binding={controlColormapBinding} />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="admin-visualization-control-view-angle">View angle</Label>
                            <select
                              id="admin-visualization-control-view-angle"
                              disabled={!visualizationIsControllable}
                              value={visualizationControlForm.viewAngle}
                              onChange={(event) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                viewAngle: event.target.value,
                              })}
                              className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <option value="">unchanged</option>
                              {VISUALIZATION_VIEW_ANGLES.map(angle => (
                                <option key={angle} value={angle}>{angle}</option>
                              ))}
                            </select>
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={controlTimestepBinding.id}>Timestep</Label>
                            <Input
                              id={controlTimestepBinding.id}
                              disabled={!visualizationIsControllable}
                              value={visualizationControlForm.timestep}
                              onChange={(event) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                timestep: event.target.value,
                              })}
                              placeholder="unchanged"
                              aria-invalid={controlTimestepBinding.validation.invalid || undefined}
                              aria-describedby={
                                controlTimestepBinding.validation.messages.length > 0
                                  ? controlTimestepBinding.messageId
                                  : undefined
                              }
                              className={cn(
                                controlTimestepBinding.validation.invalid
                                && 'border-destructive focus-visible:ring-destructive',
                              )}
                            />
                            <FieldValidationMessages binding={controlTimestepBinding} />
                          </div>
                        </div>
                        <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
                          <div className="space-y-2">
                            <Label htmlFor={controlDeltaAzimuthBinding.id}>Delta Azimuth</Label>
                            <Input
                              id={controlDeltaAzimuthBinding.id}
                              disabled={!visualizationIsControllable}
                              value={visualizationControlForm.deltaAzimuth}
                              onChange={(event) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                deltaAzimuth: event.target.value,
                              })}
                              placeholder="unchanged"
                              aria-invalid={controlDeltaAzimuthBinding.validation.invalid || undefined}
                              aria-describedby={
                                controlDeltaAzimuthBinding.validation.messages.length > 0
                                  ? controlDeltaAzimuthBinding.messageId
                                  : undefined
                              }
                              className={cn(
                                controlDeltaAzimuthBinding.validation.invalid
                                && 'border-destructive focus-visible:ring-destructive',
                              )}
                            />
                            <FieldValidationMessages binding={controlDeltaAzimuthBinding} />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={controlDeltaElevationBinding.id}>Delta Elevation</Label>
                            <Input
                              id={controlDeltaElevationBinding.id}
                              disabled={!visualizationIsControllable}
                              value={visualizationControlForm.deltaElevation}
                              onChange={(event) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                deltaElevation: event.target.value,
                              })}
                              placeholder="unchanged"
                              aria-invalid={controlDeltaElevationBinding.validation.invalid || undefined}
                              aria-describedby={
                                controlDeltaElevationBinding.validation.messages.length > 0
                                  ? controlDeltaElevationBinding.messageId
                                  : undefined
                              }
                              className={cn(
                                controlDeltaElevationBinding.validation.invalid
                                && 'border-destructive focus-visible:ring-destructive',
                              )}
                            />
                            <FieldValidationMessages binding={controlDeltaElevationBinding} />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={controlZoomBinding.id}>Zoom</Label>
                            <Input
                              id={controlZoomBinding.id}
                              disabled={!visualizationIsControllable}
                              value={visualizationControlForm.zoom}
                              onChange={(event) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                zoom: event.target.value,
                              })}
                              placeholder="unchanged"
                              aria-invalid={controlZoomBinding.validation.invalid || undefined}
                              aria-describedby={
                                controlZoomBinding.validation.messages.length > 0
                                  ? controlZoomBinding.messageId
                                  : undefined
                              }
                              className={cn(
                                controlZoomBinding.validation.invalid
                                && 'border-destructive focus-visible:ring-destructive',
                              )}
                            />
                            <FieldValidationMessages binding={controlZoomBinding} />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={controlPanXBinding.id}>Pan X</Label>
                            <Input
                              id={controlPanXBinding.id}
                              disabled={!visualizationIsControllable}
                              value={visualizationControlForm.panX}
                              onChange={(event) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                panX: event.target.value,
                              })}
                              placeholder="unchanged"
                              aria-invalid={controlPanXBinding.validation.invalid || undefined}
                              aria-describedby={
                                controlPanXBinding.validation.messages.length > 0
                                  ? controlPanXBinding.messageId
                                  : undefined
                              }
                              className={cn(
                                controlPanXBinding.validation.invalid
                                && 'border-destructive focus-visible:ring-destructive',
                              )}
                            />
                            <FieldValidationMessages binding={controlPanXBinding} />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={controlPanYBinding.id}>Pan Y</Label>
                            <Input
                              id={controlPanYBinding.id}
                              disabled={!visualizationIsControllable}
                              value={visualizationControlForm.panY}
                              onChange={(event) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                panY: event.target.value,
                              })}
                              placeholder="unchanged"
                              aria-invalid={controlPanYBinding.validation.invalid || undefined}
                              aria-describedby={
                                controlPanYBinding.validation.messages.length > 0
                                  ? controlPanYBinding.messageId
                                  : undefined
                              }
                              className={cn(
                                controlPanYBinding.validation.invalid
                                && 'border-destructive focus-visible:ring-destructive',
                              )}
                            />
                            <FieldValidationMessages binding={controlPanYBinding} />
                          </div>
                          <div className="space-y-2">
                            <div className="flex min-h-10 items-end gap-2 pb-2">
                              <Checkbox
                                id={controlResetBinding.id}
                                disabled={!visualizationIsControllable}
                                checked={visualizationControlForm.reset}
                                onCheckedChange={(checked) => onVisualizationControlFormChange({
                                  ...visualizationControlForm,
                                  reset: checked === true,
                                })}
                                aria-invalid={controlResetBinding.validation.invalid || undefined}
                                aria-describedby={
                                  controlResetBinding.validation.messages.length > 0
                                    ? controlResetBinding.messageId
                                    : undefined
                                }
                                className={cn(
                                  controlResetBinding.validation.invalid
                                  && 'border-destructive focus-visible:ring-destructive',
                                )}
                              />
                              <Label htmlFor={controlResetBinding.id}>Reset Camera</Label>
                            </div>
                            <FieldValidationMessages binding={controlResetBinding} />
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          disabled={
                            updateVisualization.isPending
                            || !visualizationIsControllable
                          }
                          onClick={onApplyVisualizationControls}
                        >
                          {updateVisualization.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          Apply Controls
                        </Button>

                        <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto_auto]">
                          <div className="space-y-2">
                            <Label htmlFor={screenshotWidthBinding.id}>Screenshot Width</Label>
                            <Input
                              id={screenshotWidthBinding.id}
                              disabled={!visualizationIsControllable}
                              value={screenshotForm.width}
                              onChange={(event) => onScreenshotFormChange({
                                ...screenshotForm,
                                width: event.target.value,
                              })}
                              placeholder="optional"
                              aria-invalid={screenshotWidthBinding.validation.invalid || undefined}
                              aria-describedby={
                                screenshotWidthBinding.validation.messages.length > 0
                                  ? screenshotWidthBinding.messageId
                                  : undefined
                              }
                              className={cn(
                                screenshotWidthBinding.validation.invalid
                                && 'border-destructive focus-visible:ring-destructive',
                              )}
                            />
                            <FieldValidationMessages binding={screenshotWidthBinding} />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={screenshotHeightBinding.id}>Screenshot Height</Label>
                            <Input
                              id={screenshotHeightBinding.id}
                              disabled={!visualizationIsControllable}
                              value={screenshotForm.height}
                              onChange={(event) => onScreenshotFormChange({
                                ...screenshotForm,
                                height: event.target.value,
                              })}
                              placeholder="optional"
                              aria-invalid={screenshotHeightBinding.validation.invalid || undefined}
                              aria-describedby={
                                screenshotHeightBinding.validation.messages.length > 0
                                  ? screenshotHeightBinding.messageId
                                  : undefined
                              }
                              className={cn(
                                screenshotHeightBinding.validation.invalid
                                && 'border-destructive focus-visible:ring-destructive',
                              )}
                            />
                            <FieldValidationMessages binding={screenshotHeightBinding} />
                          </div>
                          <div className="flex items-end">
                            <label className="flex min-h-10 items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                className="h-4 w-4"
                                disabled={!visualizationIsControllable}
                                checked={screenshotForm.transparent}
                                onChange={(event) => onScreenshotFormChange({
                                  ...screenshotForm,
                                  transparent: event.target.checked,
                                })}
                              />
                              Transparent background
                            </label>
                          </div>
                          <div className="flex items-end">
                            <Button
                              variant="outline"
                              disabled={
                                screenshot.isPending
                                || !visualizationIsControllable
                              }
                              onClick={onDownloadScreenshot}
                            >
                              {screenshot.isPending ? (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              ) : (
                                <Download className="mr-2 h-4 w-4" />
                              )}
                              Screenshot PNG
                            </Button>
                          </div>
                        </div>
                      </>
                    ) : null}
                  </div>
                ) : (
                  <Alert>
                    <ImageIcon className="h-4 w-4" />
                    <AlertTitle>No visualization session selected</AlertTitle>
                    <AlertDescription>
                      Create a session above or open an existing visualizationId from the URL.
                    </AlertDescription>
                  </Alert>
                )}
              </div>
            </>
          ) : null}
        </div>
      ) : (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>No result selected</AlertTitle>
          <AlertDescription>
            Select a result from the table to inspect summary, files, and visualization sessions.
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
