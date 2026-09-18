import { getHistoricalJobInputFile, getJob, type HistoricalJobInputFile, type JobDetail } from '@/lib/api/jobs';
import { ApiError } from '@/lib/apiClient';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';

export interface JobInputPreviewState {
  jobId: string | null;
  status: 'idle' | 'waiting' | 'loading' | 'ready' | 'unavailable' | 'error';
  file: Pick<HistoricalJobInputFile, 'title' | 'filename' | 'content'> | null;
  error: unknown;
  message: 'waiting' | 'timedOut' | 'terminal' | 'conflict' | 'fileMissing' | 'notFound' | 'forbidden' | 'authentication' | 'transport' | null;
  canRetry: boolean;
}

const RETRY_DELAYS = [1_000, 2_000, 4_000, 8_000, 8_000] as const;
const TOTAL_TIMEOUT = 30_000;
const TERMINAL_STATUSES = new Set(['failed', 'cancelled', 'completed']);
export type JobInputReadiness = Pick<JobDetail, 'jobId' | 'simulationId' | 'labJobId' | 'status'>;

interface PreviewEntry {
  job: JobInputReadiness | null;
  request?: JobInputPreviewRequest;
}
interface SubmissionAttempt {
  simulationId: string;
  knownJobIds: Set<string>;
}

// One account-scoped entry owns readiness and the visible consumers' request.
const entries = new Map<string, PreviewEntry>();
const submissions = new Set<SubmissionAttempt>();

function getEntry(jobId: string): PreviewEntry {
  let entry = entries.get(jobId);
  if (!entry) {
    entry = { job: null };
    entries.set(jobId, entry);
  }
  return entry;
}

/** Uses the existing active Simulation stream; never opens another socket. */
export function observeJobInputReadiness(jobs: readonly JobInputReadiness[], epoch = getAuthSessionEpoch()): void {
  if (epoch !== getAuthSessionEpoch()) return;
  for (const { jobId, simulationId, labJobId, status } of jobs) {
    const entry = getEntry(jobId);
    entry.job = { jobId, simulationId, labJobId, status };
    entry.request?.confirmReadiness();
  }
}

/** Before 201, the attempt's baseline distinguishes new candidates from existing Jobs. */
export async function trackJobInputSubmission<T extends JobInputReadiness>(
  simulationId: string, knownJobIds: readonly string[], submit: () => Promise<T>,
): Promise<T> {
  const epoch = getAuthSessionEpoch();
  const attempt = { simulationId, knownJobIds: new Set(knownJobIds) };
  submissions.add(attempt);
  try {
    const response = await submit();
    if (epoch === getAuthSessionEpoch()) {
      submissions.delete(attempt);
      // A confirmed Job must not be held by another concurrent submission.
      submissions.forEach(pending => pending.knownJobIds.add(response.jobId));
      observeJobInputReadiness([response], epoch);
    }
    return response;
  } finally {
    submissions.delete(attempt);
    if (epoch === getAuthSessionEpoch()) {
      entries.forEach(entry => {
        if (entry.job?.simulationId === simulationId) entry.request?.reconcile();
      });
    }
  }
}

export function idleJobInputPreview(jobId: string | null = null): JobInputPreviewState {
  return { jobId, status: 'idle', file: null, error: null, message: null, canRetry: !!jobId };
}

/** One bounded read/recovery generation, shared only while at least one visible consumer owns it. */
class JobInputPreviewRequest {
  readonly listeners = new Set<(state: JobInputPreviewState) => void>();
  state: JobInputPreviewState;
  private readonly epoch = getAuthSessionEpoch();
  private readonly deadline = Date.now() + TOTAL_TIMEOUT;
  private deadlineTimer: ReturnType<typeof setTimeout> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private active: { controller: AbortController; kind: 'detail' | 'input' } | null = null;
  private retryCount = 0;
  private inputCount = 0;
  private needsConfirmation = false;
  private finished = false;

  constructor(readonly jobId: string, private readonly entry: PreviewEntry) {
    this.state = { ...idleJobInputPreview(jobId), status: 'waiting', message: 'waiting', canRetry: false };
  }

  start(): void {
    this.deadlineTimer = setTimeout(() => this.unavailable('timedOut'), TOTAL_TIMEOUT);
    if (this.entry.job) this.reconcile();
    else this.read('detail');
  }

  private emit(patch: Partial<JobInputPreviewState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(listener => listener(this.state));
  }

  private isCurrent(): boolean {
    return !this.finished && this.epoch === getAuthSessionEpoch();
  }

  private clearRetry(): void {
    clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
  }

  private stop(): void {
    this.finished = true;
    this.clearRetry();
    clearTimeout(this.deadlineTimer);
    this.active?.controller.abort();
    this.active = null;
  }

  dispose(): void {
    this.stop();
    this.state = idleJobInputPreview(this.jobId);
  }

  clearForAccountChange(): void {
    this.stop();
    this.emit(idleJobInputPreview(this.jobId));
  }

  private unavailable(message: 'timedOut' | 'terminal'): void {
    if (!this.isCurrent()) return;
    this.stop();
    this.emit({ status: 'unavailable', file: null, error: null, message, canRetry: true });
  }

  private wait(): void {
    this.emit({ status: 'waiting', file: null, error: null, message: 'waiting', canRetry: false });
    if (this.retryTimer !== undefined || this.active) return;
    if (this.retryCount >= RETRY_DELAYS.length || this.inputCount >= RETRY_DELAYS.length + 1) {
      this.unavailable('timedOut');
      return;
    }
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      if (!this.isCurrent()) return;
      this.retryCount += 1;
      this.read('detail');
    }, RETRY_DELAYS[this.retryCount]);
  }

  confirmReadiness(): void {
    this.needsConfirmation = false;
    this.reconcile();
  }

  reconcile(): void {
    if (!this.isCurrent()) return;
    if (Date.now() >= this.deadline) { this.unavailable('timedOut'); return; }
    const job = this.entry.job;
    if (job && [...submissions].some(attempt => attempt.simulationId === job.simulationId && !attempt.knownJobIds.has(this.jobId))) {
      this.wait();
      return;
    }
    if (!job?.labJobId?.trim()) {
      if (job && TERMINAL_STATUSES.has(job.status)) this.unavailable('terminal');
      else this.wait();
      return;
    }
    if (this.active?.kind === 'input') return;
    if (this.needsConfirmation) { this.wait(); return; }
    if (this.inputCount >= RETRY_DELAYS.length + 1) { this.unavailable('timedOut'); return; }
    // A ready WS/create response wins over a slower HTTP detail read.
    this.active?.controller.abort();
    this.active = null;
    this.clearRetry();
    this.read('input');
  }

  /** Detail and file reads share cancellation, deadline and stale-response checks. */
  private async read(kind: 'detail' | 'input'): Promise<void> {
    if (!this.isCurrent() || this.active) return;
    const request = { controller: new AbortController(), kind };
    this.active = request;
    const options = {
      cache: 'no-store' as const,
      signal: request.controller.signal,
      timeoutMs: Math.max(1, this.deadline - Date.now()),
    };
    if (kind === 'input') {
      this.inputCount += 1;
      this.emit({ status: 'loading', file: null, error: null, message: null, canRetry: false });
    }
    try {
      if (kind === 'input') {
        const { title, filename, content } = await getHistoricalJobInputFile(this.jobId, options);
        if (!this.isCurrent() || this.active !== request) return;
        this.stop();
        this.emit({ status: 'ready', file: { title, filename, content }, error: null, message: null, canRetry: true });
      } else {
        const job = await getJob(this.jobId, { sync: false }, options);
        if (!this.isCurrent() || this.active !== request) return;
        if (job.jobId !== this.jobId) throw new ApiError(502, { error: {
          code: 'INVALID_JOB_RESPONSE', message: 'The Job detail does not match the selected Job.',
        } });
        this.active = null;
        observeJobInputReadiness([job], this.epoch);
      }
    } catch (error) {
      if (!this.isCurrent() || request.controller.signal.aborted || this.active !== request) return;
      this.active = null;
      if (kind === 'input' && error instanceof ApiError && error.status === 409 && error.code === 'LAB_JOB_ID_REQUIRED') {
        this.needsConfirmation = true; // Require a new detail/WS observation after the rejection.
        this.wait();
      } else this.fail(error);
    }
  }

  private fail(error: unknown): void {
    if (!this.isCurrent()) return;
    if (error instanceof DOMException && error.name === 'AbortError') {
      this.stop();
      this.emit(idleJobInputPreview(this.jobId));
      return;
    }
    let message: JobInputPreviewState['message'] = 'transport';
    let canRetry = true;
    if (error instanceof ApiError) {
      if (error.status === 409) message = 'conflict';
      else if (error.status === 404 && error.code === 'HISTORICAL_INPUT_NOT_FOUND') message = 'fileMissing';
      else if (error.status === 404 && error.code === 'NOT_FOUND') { message = 'notFound'; canRetry = false; }
      else if (error.status === 403) { message = 'forbidden'; canRetry = false; }
      else if (error.status === 401) { message = 'authentication'; canRetry = false; }
      else if (error.status !== 502 && error.status !== 503) message = null;
    }
    this.stop();
    this.emit({ status: 'error', file: null, error, message, canRetry });
  }
}

interface JobInputPreviewSubscription {
  unsubscribe: () => void;
  retry: () => void;
}

/** Stored files share one request per account/Job, separately from parameter previews. */
export function subscribeJobInputPreview(
  jobId: string,
  listener: (state: JobInputPreviewState) => void,
): JobInputPreviewSubscription {
  const entry = getEntry(jobId);
  const isNew = !entry.request;
  const request = entry.request ??= new JobInputPreviewRequest(jobId, entry);
  request.listeners.add(listener);
  listener(request.state);
  if (isNew) request.start();
  return {
    unsubscribe: () => {
      const current = entry.request;
      current?.listeners.delete(listener);
      if (current && current.listeners.size === 0) {
        current.dispose();
        entry.request = undefined;
      }
    },
    retry: () => {
      const current = entry.request;
      if (!current?.state.canRetry) return;
      const next = new JobInputPreviewRequest(jobId, entry);
      current.listeners.forEach(subscriber => next.listeners.add(subscriber));
      current.dispose();
      entry.request = next;
      next.start();
    },
  };
}

subscribeAuthSessionChanged(() => {
  entries.forEach(entry => {
    entry.request?.clearForAccountChange();
    entry.request = undefined;
  });
  entries.clear();
  submissions.clear();
});
