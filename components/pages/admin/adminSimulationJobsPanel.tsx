'use client';

import type { ReactNode } from 'react';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  formatDate,
  formatMpiNodes,
  formatNullableNumber,
} from '@/components/pages/admin/adminFormatters';
import {
  AdminErrorDescription,
  CopyableText,
  StatusBadge,
} from '@/components/pages/admin/adminSharedPresenters';
import type {
  JobDetail,
  JobEvent,
  JobSummary,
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

interface MutationErrorState {
  error: unknown;
  isError: boolean;
}

interface AdminSimulationJobsPanelProps {
  canCancelSelectedJob: boolean;
  cancelJob: MutationErrorState;
  isSyncPending: boolean;
  jobEvents: ListState<JobEvent>;
  jobs: ListState<JobSummary>;
  selectedJob: DetailState<JobDetail>;
  selectedJobId: string;
  selectedJobIsActive: boolean;
  selectedJobStatus?: string | null;
  syncJob: MutationErrorState;
  onCacheRefresh: () => void;
  onCancelJob: (jobId: string) => void;
  onSelectJob: (jobId: string) => void;
  onSyncJob: (jobId: string) => void;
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

export function AdminSimulationJobsPanel({
  canCancelSelectedJob,
  cancelJob,
  isSyncPending,
  jobEvents,
  jobs,
  selectedJob,
  selectedJobId,
  selectedJobIsActive,
  selectedJobStatus,
  syncJob,
  onCacheRefresh,
  onCancelJob,
  onSelectJob,
  onSyncJob,
}: AdminSimulationJobsPanelProps) {
  return (
    <div className="space-y-4 rounded-md border p-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="font-medium">Jobs</p>
          <p className="text-sm text-muted-foreground">
            Cache-only reads use sync=false. Lab sync only runs from the Sync Lab button.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={jobs.isFetching}
            onClick={onCacheRefresh}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Cache Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!selectedJobId || isSyncPending}
            onClick={() => selectedJobId && onSyncJob(selectedJobId)}
          >
            {isSyncPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" />
            )}
            Sync Lab
          </Button>
          <Button
            variant="destructive"
            size="sm"
            disabled={!canCancelSelectedJob}
            onClick={() => selectedJobId && onCancelJob(selectedJobId)}
          >
            Cancel Job
          </Button>
        </div>
      </div>

      {jobs.isError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Job list failed</AlertTitle>
          <AdminErrorDescription error={jobs.error} />
        </Alert>
      )}
      {syncJob.isError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Lab sync failed</AlertTitle>
          <AdminErrorDescription error={syncJob.error} />
        </Alert>
      )}
      {cancelJob.isError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Job cancellation failed</AlertTitle>
          <AdminErrorDescription error={cancelJob.error} />
        </Alert>
      )}

      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Job ID</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>MPI Nodes</TableHead>
              <TableHead>MPI Processes</TableHead>
              <TableHead>Submitted</TableHead>
              <TableHead>Started</TableHead>
              <TableHead>Finished</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {jobs.isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground">
                  Loading jobs...
                </TableCell>
              </TableRow>
            ) : jobs.data?.items.length ? (
              jobs.data.items.map((job) => {
                const isSelected = selectedJobId === job.jobId;
                return (
                  <TableRow
                    key={job.jobId}
                    className={`cursor-pointer ${isSelected ? 'bg-muted/70' : ''}`}
                    onClick={() => onSelectJob(job.jobId)}
                  >
                    <TableCell className="max-w-[220px]">
                      <CopyableText value={job.jobId} className="truncate" buttonLabel="Copy job ID" />
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={job.status} />
                    </TableCell>
                    <TableCell className="max-w-[180px] truncate text-xs">
                      {formatMpiNodes(job.mpiNodes)}
                    </TableCell>
                    <TableCell>{formatNullableNumber(job.mpiProcesses)}</TableCell>
                    <TableCell>{formatDate(job.submittedAt)}</TableCell>
                    <TableCell>{formatDate(job.startedAt)}</TableCell>
                    <TableCell>{formatDate(job.finishedAt)}</TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground">
                  No jobs for this simulation.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {selectedJobId ? (
        <div className="space-y-4 rounded-md border bg-muted/20 p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="font-medium">Job Detail</p>
              <CopyableText
                value={selectedJobId}
                className="text-muted-foreground"
                buttonLabel="Copy job ID"
              />
            </div>
            {selectedJobIsActive ? (
              <Badge variant="secondary">cache-only polling every 10s</Badge>
            ) : selectedJobStatus ? (
              <Badge variant="outline">terminal or idle</Badge>
            ) : null}
          </div>

          {selectedJob.isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading job detail...
            </div>
          ) : selectedJob.isError ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Job detail failed</AlertTitle>
              <AdminErrorDescription error={selectedJob.error} />
            </Alert>
          ) : selectedJob.data ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <DetailItem label="Status" value={<StatusBadge status={selectedJob.data.status} />} />
                <DetailItem
                  label="Lab Job ID"
                  value={<CopyableText value={selectedJob.data.labJobId} buttonLabel="Copy Lab job ID" />}
                />
                <DetailItem label="Progress" value={formatNullableNumber(selectedJob.data.progress, '%')} />
                <DetailItem label="Current Step" value={selectedJob.data.currentStep || '-'} />
                <DetailItem
                  label="Result ID"
                  value={<CopyableText value={selectedJob.data.resultId} buttonLabel="Copy result ID" />}
                />
                <DetailItem label="MPI Processes" value={formatNullableNumber(selectedJob.data.mpiProcesses)} />
                <DetailItem label="MPI Nodes" value={formatMpiNodes(selectedJob.data.mpiNodes)} />
                <DetailItem label="Error Message" value={selectedJob.data.errorMessage || '-'} />
              </div>
              {selectedJobIsActive && !selectedJob.data.labJobId && (
                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Cancel unavailable</AlertTitle>
                  <AlertDescription>
                    This active job has no labJobId, so cancellation is disabled.
                  </AlertDescription>
                </Alert>
              )}
            </>
          ) : null}

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium">Event Log</p>
              {jobEvents.isFetching && (
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              )}
            </div>
            {jobEvents.isError ? (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Job events failed</AlertTitle>
                <AdminErrorDescription error={jobEvents.error} />
              </Alert>
            ) : (
              <div className="overflow-x-auto rounded-md border bg-background">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Type</TableHead>
                      <TableHead>Message</TableHead>
                      <TableHead>Created</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {jobEvents.isLoading ? (
                      <TableRow>
                        <TableCell colSpan={3} className="text-center text-muted-foreground">
                          Loading events...
                        </TableCell>
                      </TableRow>
                    ) : jobEvents.data?.items.length ? (
                      jobEvents.data.items.map((event) => (
                        <TableRow key={event.eventId}>
                          <TableCell className="font-mono text-xs">{event.type}</TableCell>
                          <TableCell>{event.message}</TableCell>
                          <TableCell>{formatDate(event.createdAt)}</TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={3} className="text-center text-muted-foreground">
                          No events for this job.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>No job selected</AlertTitle>
          <AlertDescription>
            Select a job from the table to inspect detail and events.
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
