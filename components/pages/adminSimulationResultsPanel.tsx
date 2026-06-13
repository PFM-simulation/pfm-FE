'use client';

import type { ReactNode } from 'react';
import {
  AlertCircle,
  Download,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
} from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
} from '@/components/pages/adminFormatters';
import {
  AdminErrorDescription,
  CopyableText,
  StatusBadge,
} from '@/components/pages/adminSharedPresenters';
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
  viewerUrlIsSafe: boolean;
  visualizationControlForm: VisualizationControlFormValues;
  visualizationCreateForm: VisualizationCreateFormValues;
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
  onOpenViewer: (viewerUrl: string) => void;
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
  viewerUrlIsSafe,
  visualizationControlForm,
  visualizationCreateForm,
  visualizationIsActive,
  onApplyVisualizationControls,
  onCloseVisualization,
  onCreateVisualization,
  onDownloadResultFile,
  onDownloadScreenshot,
  onFieldFileFiltersChange,
  onLoadFieldFiles,
  onLoadFields,
  onOpenViewer,
  onRefreshResults,
  onRefreshVisualization,
  onScreenshotFormChange,
  onSelectResult,
  onVisualizationControlFormChange,
  onVisualizationCreateFormChange,
}: AdminSimulationResultsPanelProps) {
  const fieldFilesData = fieldFiles.data ?? null;
  const visualizationDetail = selectedVisualization.data;
  const visualizationError =
    createVisualization.error
    || selectedVisualization.error
    || updateVisualization.error
    || closeVisualization.error
    || screenshot.error;
  const isVisualizationError =
    createVisualization.isError
    || selectedVisualization.isError
    || updateVisualization.isError
    || closeVisualization.isError
    || screenshot.isError;
  const isCreateDisabled =
    createVisualization.isPending
    || !visualizationCreateForm.field.trim()
    || !visualizationCreateForm.colormap.trim()
    || !visualizationCreateForm.viewAngle.trim();

  return (
    <div className="space-y-4 rounded-md border p-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="font-medium">Results</p>
          <p className="text-sm text-muted-foreground">
            Result list and detail may synchronize lightweight Lab metadata. Field catalogs are manual.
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
                <DetailItem label="App Directory" value={formatUnknown(selectedResultSummary?.appDirectory)} />
                <DetailItem label="Trame Session" value={formatUnknown(selectedResultSummary?.trameSessionId)} />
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
                    HTTP-based Trame session controls. WebSocket proxy UI is out of scope for this phase.
                  </p>
                </div>

                {isVisualizationError && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Visualization operation failed</AlertTitle>
                    <AdminErrorDescription error={visualizationError} />
                  </Alert>
                )}

                <div className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto]">
                  <div className="space-y-2">
                    <Label>Field</Label>
                    <Input
                      value={visualizationCreateForm.field}
                      onChange={(event) => onVisualizationCreateFormChange({
                        ...visualizationCreateForm,
                        field: event.target.value,
                      })}
                      placeholder={fallbackFieldNames[0] || 'TEMP'}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Colormap</Label>
                    <Input
                      value={visualizationCreateForm.colormap}
                      onChange={(event) => onVisualizationCreateFormChange({
                        ...visualizationCreateForm,
                        colormap: event.target.value,
                      })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>View Angle</Label>
                    <Input
                      value={visualizationCreateForm.viewAngle}
                      onChange={(event) => onVisualizationCreateFormChange({
                        ...visualizationCreateForm,
                        viewAngle: event.target.value,
                      })}
                    />
                  </div>
                  <div className="flex items-end">
                    <Button
                      disabled={isCreateDisabled}
                      onClick={onCreateVisualization}
                    >
                      {createVisualization.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Create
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
                          disabled={closeVisualization.isPending}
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
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          <DetailItem label="Status" value={<StatusBadge status={visualizationDetail.status} />} />
                          <DetailItem
                            label="Viewer URL"
                            value={<CopyableText value={visualizationDetail.viewerUrl} buttonLabel="Copy viewer URL" />}
                          />
                          <DetailItem
                            label="WebSocket URL"
                            value={<CopyableText value={visualizationDetail.websocketUrl} buttonLabel="Copy websocket URL" />}
                          />
                          <DetailItem label="Fields Available" value={formatUnknown(visualizationDetail.fieldsAvailable)} />
                          <DetailItem label="Current Timestep" value={formatNullableNumber(visualizationDetail.currentTimestep)} />
                          <DetailItem label="Total Timesteps" value={formatNullableNumber(visualizationDetail.totalTimesteps)} />
                        </div>

                        {visualizationDetail.viewerUrl && (
                          <div className="space-y-2">
                            <div className="flex flex-wrap gap-2">
                              {viewerUrlIsSafe ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => onOpenViewer(visualizationDetail.viewerUrl || '')}
                                >
                                  Open viewer
                                </Button>
                              ) : (
                                <Badge variant="outline">Viewer URL is not iframe-safe</Badge>
                              )}
                            </div>
                            {viewerUrlIsSafe ? (
                              <iframe
                                title="Visualization viewer"
                                src={visualizationDetail.viewerUrl}
                                className="h-80 w-full rounded-md border"
                              />
                            ) : (
                              <Alert>
                                <AlertCircle className="h-4 w-4" />
                                <AlertTitle>Viewer iframe disabled</AlertTitle>
                                <AlertDescription>
                                  The viewer URL is not http/https, so it will not be embedded.
                                </AlertDescription>
                              </Alert>
                            )}
                          </div>
                        )}

                        <div className="grid gap-3 md:grid-cols-3">
                          <div className="space-y-2">
                            <Label>Field</Label>
                            <Input
                              value={visualizationControlForm.field}
                              onChange={(event) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                field: event.target.value,
                              })}
                              placeholder="unchanged"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Colormap</Label>
                            <Input
                              value={visualizationControlForm.colormap}
                              onChange={(event) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                colormap: event.target.value,
                              })}
                              placeholder="unchanged"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Timestep</Label>
                            <Input
                              value={visualizationControlForm.timestep}
                              onChange={(event) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                timestep: event.target.value,
                              })}
                              placeholder="unchanged"
                            />
                          </div>
                        </div>
                        <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
                          <div className="space-y-2">
                            <Label>Delta Azimuth</Label>
                            <Input
                              value={visualizationControlForm.deltaAzimuth}
                              onChange={(event) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                deltaAzimuth: event.target.value,
                              })}
                              placeholder="unchanged"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Delta Elevation</Label>
                            <Input
                              value={visualizationControlForm.deltaElevation}
                              onChange={(event) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                deltaElevation: event.target.value,
                              })}
                              placeholder="unchanged"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Zoom</Label>
                            <Input
                              value={visualizationControlForm.zoom}
                              onChange={(event) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                zoom: event.target.value,
                              })}
                              placeholder="unchanged"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Pan X</Label>
                            <Input
                              value={visualizationControlForm.panX}
                              onChange={(event) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                panX: event.target.value,
                              })}
                              placeholder="unchanged"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Pan Y</Label>
                            <Input
                              value={visualizationControlForm.panY}
                              onChange={(event) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                panY: event.target.value,
                              })}
                              placeholder="unchanged"
                            />
                          </div>
                          <div className="flex items-end gap-2 pb-2">
                            <Checkbox
                              id="visualization-reset-camera"
                              checked={visualizationControlForm.reset}
                              onCheckedChange={(checked) => onVisualizationControlFormChange({
                                ...visualizationControlForm,
                                reset: checked === true,
                              })}
                            />
                            <Label htmlFor="visualization-reset-camera">Reset Camera</Label>
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          disabled={updateVisualization.isPending}
                          onClick={onApplyVisualizationControls}
                        >
                          {updateVisualization.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          Apply Controls
                        </Button>

                        <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
                          <div className="space-y-2">
                            <Label>Screenshot Width</Label>
                            <Input
                              value={screenshotForm.width}
                              onChange={(event) => onScreenshotFormChange({
                                ...screenshotForm,
                                width: event.target.value,
                              })}
                              placeholder="optional"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Screenshot Height</Label>
                            <Input
                              value={screenshotForm.height}
                              onChange={(event) => onScreenshotFormChange({
                                ...screenshotForm,
                                height: event.target.value,
                              })}
                              placeholder="optional"
                            />
                          </div>
                          <div className="flex items-end">
                            <Button
                              variant="outline"
                              disabled={screenshot.isPending}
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
