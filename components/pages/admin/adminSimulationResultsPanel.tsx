'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import { AdminMobileListItem } from '@/components/pages/admin/AdminMobileListItem';
import {
  AdminErrorDescription,
  CopyableText,
  StatusBadge,
} from '@/components/pages/admin/adminSharedPresenters';
import { AdminResultVisualization } from '@/components/pages/admin/AdminResultVisualization';
import type {
  ResultDetail,
  ResultFieldFile,
  ResultFieldFilesResponse,
  ResultFieldsResponse,
  ResultFieldSummary,
  ResultFileSummary,
  ResultSummary,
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

interface FieldFileFilterValues {
  page: string;
  size: string;
  timestep: string;
  fromTimestep: string;
  toTimestep: string;
}

interface AdminSimulationResultsPanelProps {
  fallbackFieldNames: string[];
  fieldFileFilters: FieldFileFilterValues;
  fieldFiles: FetchState<ResultFieldFilesResponse>;
  resultFields: FetchState<ResultFieldsResponse>;
  resultFieldItems: ResultFieldSummary[];
  results: ListState<ResultSummary>;
  selectedFieldName: string;
  selectedResult: DetailState<ResultDetail>;
  selectedResultId: string;
  selectedResultStatus?: string | null;
  selectedResultSummary?: ResultDetail['summary'] | null;
  onFieldFileFiltersChange: (filters: FieldFileFilterValues) => void;
  onLoadFieldFiles: (
    fieldName: string,
    overrides?: Partial<FieldFileFilterValues>,
  ) => void;
  onLoadFields: () => void;
  onRefreshResults: () => void;
  onSelectResult: (resultId: string) => void;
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
  fallbackFieldNames,
  fieldFileFilters,
  fieldFiles,
  resultFields,
  resultFieldItems,
  results,
  selectedFieldName,
  selectedResult,
  selectedResultId,
  selectedResultStatus,
  selectedResultSummary,
  onFieldFileFiltersChange,
  onLoadFieldFiles,
  onLoadFields,
  onRefreshResults,
  onSelectResult,
}: AdminSimulationResultsPanelProps) {
  const fieldFilesData = fieldFiles.data ?? null;
  const viewerFields = useMemo(() => {
    const confirmedFields = resultFields.data
      ? [
          ...resultFields.data.fields,
          ...resultFieldItems.map(field => field.fieldName),
        ]
      : fallbackFieldNames;

    return Array.from(new Set(confirmedFields.map(field => field.trim()).filter(Boolean)));
  }, [fallbackFieldNames, resultFieldItems, resultFields.data]);
  const [viewerField, setViewerField] = useState('');

  useEffect(() => {
    setViewerField(current => (
      viewerFields.includes(current) ? current : viewerFields[0] ?? ''
    ));
  }, [selectedResultId, viewerFields]);

  return (
    <div className="min-w-0 space-y-4 sm:rounded-md sm:border sm:p-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="font-medium">Results</p>
          <p className="text-sm text-muted-foreground">
            Select a Result to inspect its summary, field catalog, files, and browser visualization.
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

      <div className="hidden overflow-x-auto md:block">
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
      <div className="md:hidden">
        {results.isLoading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Loading results...</p>
        ) : results.data?.items.length ? (
          results.data.items.map((result) => {
            const isSelected = selectedResultId === result.resultId;
            return (
              <AdminMobileListItem
                key={result.resultId}
                itemValue={result.resultId}
                triggerLabel={`Show details for result ${result.resultId}`}
                onMoreClick={() => onSelectResult(result.resultId)}
                summary={(
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="truncate font-mono text-xs">{result.resultId}</p>
                    <StatusBadge status={result.status} />
                    {isSelected && <span className="text-xs text-muted-foreground">Selected</span>}
                  </div>
                )}
                details={(
                  <dl className="grid gap-3 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">Result ID</dt>
                      <dd className="mt-1"><CopyableText value={result.resultId} buttonLabel="Copy result ID" /></dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Job ID</dt>
                      <dd className="mt-1"><CopyableText value={result.jobId} buttonLabel="Copy job ID" /></dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Created</dt>
                      <dd className="mt-1">{formatDate(result.createdAt)}</dd>
                    </div>
                  </dl>
                )}
              >
                <p className="border-t pt-3 text-xs text-muted-foreground">Select this item to inspect result details.</p>
              </AdminMobileListItem>
            );
          })
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">No results for this simulation.</p>
        )}
      </div>

      {selectedResultId ? (
        <div className="min-w-0 space-y-4 sm:rounded-md sm:border sm:bg-muted/20 sm:p-3">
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
            <Tabs key={selectedResultId} defaultValue="summary" className="min-w-0">
              <div className="overflow-x-auto pb-1">
                <TabsList className="grid h-auto min-w-[28rem] grid-cols-3 sm:min-w-0">
                  <TabsTrigger value="summary" className="min-h-10">Summary</TabsTrigger>
                  <TabsTrigger value="fields" className="min-h-10">Fields &amp; Files</TabsTrigger>
                  <TabsTrigger value="visualization" className="min-h-10">Visualization</TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="summary" className="space-y-4 pt-2">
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
                <div className="hidden overflow-x-auto rounded-md border bg-background md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Type</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedResult.data.files.length ? (
                        selectedResult.data.files.map((file: ResultFileSummary) => (
                          <TableRow key={file.fileId}>
                            <TableCell>{file.name}</TableCell>
                            <TableCell>{file.type}</TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={2} className="text-center text-muted-foreground">
                            No basic files.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
                <div className="md:hidden">
                  {selectedResult.data.files.length ? (
                    selectedResult.data.files.map((file: ResultFileSummary) => (
                      <AdminMobileListItem
                        key={file.fileId}
                        itemValue={file.fileId}
                        triggerLabel={`Show details for ${file.name}`}
                        summary={<p className="truncate font-medium">{file.name}</p>}
                        details={(
                          <dl className="grid gap-3 text-sm">
                            <div>
                              <dt className="text-xs text-muted-foreground">File type</dt>
                              <dd className="mt-1 break-words">{file.type}</dd>
                            </div>
                          </dl>
                        )}
                      />
                    ))
                  ) : (
                    <p className="py-4 text-center text-sm text-muted-foreground">No basic files.</p>
                  )}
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

              </TabsContent>

              <TabsContent value="fields" className="pt-2">
              <div className="space-y-3 rounded-md border bg-background p-3">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="font-medium">Fields and Files</p>
                    <p className="text-sm text-muted-foreground">
                      The field catalog is refreshed for the selected Result. File pages are loaded on demand.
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
                {!resultFields.data && fallbackFieldNames.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {fallbackFieldNames.map((field) => (
                      <Badge key={field} variant="outline">{field}</Badge>
                    ))}
                  </div>
                )}

                {resultFields.data && (
                  <>
                  <div className="hidden overflow-x-auto rounded-md border md:block">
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
                  <div className="md:hidden">
                    {resultFieldItems.length ? (
                      resultFieldItems.map((field: ResultFieldSummary) => (
                        <AdminMobileListItem
                          key={field.fieldName}
                          itemValue={field.fieldName}
                          triggerLabel={`Show details for ${field.fieldName}`}
                          summary={(
                            <div className="flex min-w-0 items-center gap-2">
                              <p className="truncate font-mono text-xs">{field.fieldName}</p>
                              <Badge variant="outline">{field.catalogStatus}</Badge>
                            </div>
                          )}
                          details={(
                            <dl className="grid gap-3 text-sm">
                              <div className="flex items-center justify-between gap-3">
                                <dt className="text-xs text-muted-foreground">Files</dt>
                                <dd>{field.cachedFileCount}</dd>
                              </div>
                              <div className="flex items-center justify-between gap-3">
                                <dt className="text-xs text-muted-foreground">First timestep</dt>
                                <dd>{formatNullableNumber(field.firstTimestep)}</dd>
                              </div>
                              <div className="flex items-center justify-between gap-3">
                                <dt className="text-xs text-muted-foreground">Last timestep</dt>
                                <dd>{formatNullableNumber(field.lastTimestep)}</dd>
                              </div>
                              <div className="flex items-center justify-between gap-3">
                                <dt className="text-xs text-muted-foreground">Size</dt>
                                <dd>{formatBytes(field.totalSizeBytes)}</dd>
                              </div>
                            </dl>
                          )}
                        >
                          <div className="flex justify-end border-t pt-3">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={fieldFiles.isFetching}
                              onClick={() => onLoadFieldFiles(field.fieldName, { page: '1' })}
                            >
                              Load Files
                            </Button>
                          </div>
                        </AdminMobileListItem>
                      ))
                    ) : (
                      <p className="py-4 text-center text-sm text-muted-foreground">No fields returned.</p>
                    )}
                  </div>
                  </>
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
                    <div className="hidden overflow-x-auto rounded-md border md:block">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>File ID</TableHead>
                            <TableHead>Name</TableHead>
                            <TableHead>Timestep</TableHead>
                            <TableHead>Size</TableHead>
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
                              </TableRow>
                            ))
                          ) : (
                            <TableRow>
                              <TableCell colSpan={4} className="text-center text-muted-foreground">
                                No files returned.
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </div>
                    <div className="md:hidden">
                      {fieldFilesData.items.length ? (
                        fieldFilesData.items.map((file: ResultFieldFile) => (
                          <AdminMobileListItem
                            key={file.fileId}
                            itemValue={file.fileId}
                            triggerLabel={`Show details for ${file.name}`}
                            summary={<p className="truncate font-medium">{file.name}</p>}
                            details={(
                              <dl className="grid gap-3 text-sm">
                                <div>
                                  <dt className="text-xs text-muted-foreground">File ID</dt>
                                  <dd className="mt-1 break-all font-mono text-xs">{file.fileId}</dd>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                  <dt className="text-xs text-muted-foreground">Timestep</dt>
                                  <dd>{formatNullableNumber(file.timestep)}</dd>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                  <dt className="text-xs text-muted-foreground">Size</dt>
                                  <dd>{formatBytes(file.sizeBytes)}</dd>
                                </div>
                              </dl>
                            )}
                          />
                        ))
                      ) : (
                        <p className="py-4 text-center text-sm text-muted-foreground">No files returned.</p>
                      )}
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

              </TabsContent>

              <TabsContent value="visualization" className="pt-2">
              <div className="min-w-0 space-y-3">
                <div>
                  <p className="font-medium">Result Visualization</p>
                  <p className="text-sm text-muted-foreground">
                    Select a field and timestep to inspect the result. Analysis tools are available in the tools panel.
                  </p>
                </div>

                {resultFields.isFetching && viewerFields.length === 0 ? (
                  <div className="flex min-h-56 items-center justify-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading visualization fields...
                  </div>
                ) : viewerFields.length === 0 || !viewerField ? (
                  <Alert>
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>No visualization field available</AlertTitle>
                    <AlertDescription>
                      The selected Result does not expose a renderable field catalog.
                    </AlertDescription>
                  </Alert>
                ) : (
                  <AdminResultVisualization
                    result={selectedResult.data}
                    selectedField={viewerField}
                    fieldsAvailable={viewerFields}
                    onSelectedFieldChange={setViewerField}
                  />
                )}
              </div>
              </TabsContent>
            </Tabs>
          ) : null}
        </div>
      ) : (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>No result selected</AlertTitle>
          <AlertDescription>
            Select a result from the table to inspect its summary, files, and VTK fields.
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
