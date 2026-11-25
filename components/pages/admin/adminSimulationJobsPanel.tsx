'use client';

import { useState, type ReactNode } from 'react';
import { JobCheckpointControls } from '@/components/simulation/results/JobCheckpointControls';
import type { JobCheckpointState } from '@/lib/api/jobCheckpoints';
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
import { AdminMobileListItem } from '@/components/pages/admin/AdminMobileListItem';
import { AdminParameterProfile } from './AdminParameterProfile';
import { JobInputPreview } from '@/components/simulation/workbench/JobInputPreview';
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
import type { WebSocketConnectionState } from '@/lib/api/websocket';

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
  isCancelPending?: boolean;
  onCheckpointChanged?: (state: JobCheckpointState) => void;
  cancelJob: MutationErrorState;
  isSyncPending: boolean;
  jobEvents: ListState<JobEvent>;
  jobs: ListState<JobSummary>;
  liveUpdates: {
    connectionError: string | null;
    connectionState: WebSocketConnectionState | 'idle';
  };
  selectedJob: DetailState<JobDetail>;
  selectedJobId: string;
  selectedJobIsActive: boolean;
  selectedJobStatus?: string | null;
  syncJob: MutationErrorState;
  onRefresh: () => void;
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

function getLiveUpdateLabel(
  connectionState: WebSocketConnectionState | 'idle',
): string | null {
  switch (connectionState) {
    case 'connecting':
      return 'WebSocket connecting';
    case 'open':
      return 'live WebSocket updates';
    case 'reconnecting':
      return 'WebSocket reconnecting';
    case 'closed':
    case 'failed':
      return 'WebSocket unavailable';
    case 'idle':
      return null;
  }
}

/**
 * 제출/최종 설정을 읽기 전용 Markdown 프로필로 표시한다. 현재 Simulation 설정과 섞지 않는다.
 */
function JobSnapshotSection({
  label,
  snapshot,
}: {
  label: string;
  snapshot: Record<string, unknown> | null;
}) {
  return (
    <details className="rounded-md border bg-background">
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
        {label}
      </summary>
      <div className="min-w-0 border-t px-3 py-2"><AdminParameterProfile value={snapshot} /></div>
    </details>
  );
}

export function AdminSimulationJobsPanel({
  canCancelSelectedJob,
  isCancelPending = false,
  onCheckpointChanged,
  cancelJob,
  isSyncPending,
  jobEvents,
  jobs,
  liveUpdates,
  selectedJob,
  selectedJobId,
  selectedJobIsActive,
  selectedJobStatus,
  syncJob,
  onRefresh,
  onCancelJob,
  onSelectJob,
  onSyncJob,
}: AdminSimulationJobsPanelProps) {
  const [checkpointBusy, setCheckpointBusy] = useState(false);
  const liveUpdateLabel = getLiveUpdateLabel(liveUpdates.connectionState);

  return (
    <div className="space-y-4 rounded-md border p-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">Jobs</p>
            {liveUpdateLabel && <Badge variant="secondary">{liveUpdateLabel}</Badge>}
          </div>
          <p className="text-sm text-muted-foreground">
            Initial and manual reads use HTTP. Active Job changes arrive through the Simulation WebSocket.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={jobs.isFetching}
            onClick={onRefresh}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh Job Data
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!selectedJobId || isSyncPending || checkpointBusy || isCancelPending}
            onClick={() => selectedJobId && onSyncJob(selectedJobId)}
          >
            {isSyncPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" />
            )}
            Sync Lab
          </Button>
          {selectedJob.data?.jobId === selectedJobId && selectedJob.data.labJobId && (
            <JobCheckpointControls
              key={selectedJobId}
              jobId={selectedJobId}
              status={selectedJob.data.status}
              disabled={isSyncPending || isCancelPending}
              onBusyChange={setCheckpointBusy}
              onChanged={onCheckpointChanged}
            />
          )}
          <Button
            variant="destructive"
            size="sm"
            disabled={!canCancelSelectedJob || checkpointBusy || isCancelPending}
            onClick={() => selectedJobId && onCancelJob(selectedJobId)}
          >
            Stop Job
          </Button>
        </div>
      </div>

      {['pausing', 'paused', 'resuming'].includes(selectedJobStatus ?? '') && (
        <p className="text-sm text-muted-foreground">
          To stop this Job, resume it and wait until its status is Running. Stopping is unavailable during checkpoint control.
        </p>
      )}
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

      <div className="hidden overflow-x-auto md:block">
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
      <div className="md:hidden">
        {jobs.isLoading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Loading jobs...</p>
        ) : jobs.data?.items.length ? (
          jobs.data.items.map((job) => {
            const isSelected = selectedJobId === job.jobId;
            return (
              <AdminMobileListItem
                key={job.jobId}
                itemValue={job.jobId}
                triggerLabel={`Show details for job ${job.jobId}`}
                onMoreClick={() => onSelectJob(job.jobId)}
                summary={(
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="truncate font-mono text-xs">{job.jobId}</p>
                    <StatusBadge status={job.status} />
                    {isSelected && <span className="text-xs text-muted-foreground">Selected</span>}
                  </div>
                )}
                details={(
                  <dl className="grid gap-3 text-sm">
                    <div>
                      <dt className="text-xs text-muted-foreground">Job ID</dt>
                      <dd className="mt-1"><CopyableText value={job.jobId} buttonLabel="Copy job ID" /></dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">MPI nodes</dt>
                      <dd className="mt-1 break-words">{formatMpiNodes(job.mpiNodes)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">MPI processes</dt>
                      <dd className="mt-1">{formatNullableNumber(job.mpiProcesses)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Submitted</dt>
                      <dd className="mt-1">{formatDate(job.submittedAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Started</dt>
                      <dd className="mt-1">{formatDate(job.startedAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Finished</dt>
                      <dd className="mt-1">{formatDate(job.finishedAt)}</dd>
                    </div>
                  </dl>
                )}
              >
                <p className="border-t pt-3 text-xs text-muted-foreground">Select this item to inspect its job detail and events.</p>
              </AdminMobileListItem>
            );
          })
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">No jobs for this simulation.</p>
        )}
      </div>

      {liveUpdates.connectionError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Live Job updates failed</AlertTitle>
          <AlertDescription>{liveUpdates.connectionError}</AlertDescription>
        </Alert>
      )}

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
            {!selectedJobIsActive && selectedJobStatus ? (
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

              <JobInputPreview key={selectedJobId} jobId={selectedJobId} />
              <JobSnapshotSection
                label="Submitted parameter profile"
                snapshot={selectedJob.data.parameterSnapshot}
              />
              <JobSnapshotSection
                label="Final parameter profile"
                snapshot={selectedJob.data.finalParameterSnapshot}
              />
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
              <>
              <div className="hidden overflow-x-auto rounded-md border bg-background md:block">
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
              <div className="md:hidden">
                {jobEvents.isLoading ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">Loading events...</p>
                ) : jobEvents.data?.items.length ? (
                  jobEvents.data.items.map((event) => (
                    <AdminMobileListItem
                      key={event.eventId}
                      itemValue={event.eventId}
                      triggerLabel={`Show details for ${event.type} event`}
                      summary={(
                        <div className="flex min-w-0 items-center gap-2">
                          <p className="truncate font-mono text-xs">{event.type}</p>
                          <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                            {formatDate(event.createdAt)}
                          </span>
                        </div>
                      )}
                      details={(
                        <dl className="grid gap-3 text-sm">
                          <div>
                            <dt className="text-xs text-muted-foreground">Message</dt>
                            <dd className="mt-1 break-words">{event.message || '-'}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted-foreground">Created</dt>
                            <dd className="mt-1">{formatDate(event.createdAt)}</dd>
                          </div>
                        </dl>
                      )}
                    />
                  ))
                ) : (
                  <p className="py-4 text-center text-sm text-muted-foreground">No events for this job.</p>
                )}
              </div>
              </>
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
