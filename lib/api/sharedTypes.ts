export const SIMULATION_STATUSES = [
  'draft',
  'ready',
  'queued',
  'running',
  'completed',
  'failed',
] as const;

export type SimulationStatus = (typeof SIMULATION_STATUSES)[number];

export const JOB_STATUSES = [
  'submitted',
  'pending',
  'running',
  'completed',
  'failed',
  'cancelled',
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

export const RESULT_STATUSES = ['completed', 'failed'] as const;

export type ResultStatus = (typeof RESULT_STATUSES)[number];

export const RESULT_FILE_TYPES = ['input', 'output', 'log', 'metadata', 'image', 'other'] as const;

export type ResultFileType = (typeof RESULT_FILE_TYPES)[number];

export const VISUALIZATION_STATUSES = [
  'created',
  'active',
  'closing',
  'closed',
  'failed',
] as const;

export type VisualizationStatus = (typeof VISUALIZATION_STATUSES)[number];

export interface Composition {
  solutes: Record<string, number>;
  solvent: string;
}

export type SimulationCompositionDto = Composition | Record<string, unknown>;

export interface SimulationWarning {
  field?: string;
  code?: string;
  reason?: string;
  severity?: string;
  message?: string;
  original?: unknown;
  normalized?: unknown;
  applied?: unknown;
  from?: unknown;
  to?: unknown;
  [key: string]: unknown;
}

/**
 * Simulation detail may contain either a legacy typed snapshot or the current
 * Lab dictionary snapshot persisted by manual PUT or validated LLM output.
 * Resource-specific code narrows it at its boundary.
 */
export type SimulationParametersDto = Record<string, unknown>;

export interface SyncOption {
  sync?: boolean;
}

export interface JobSummary {
  jobId: string;
  status: JobStatus;
  title: string;
  description: string | null;
  mpiNodes: string[];
  mpiProcesses: number | null;
  submittedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface JobDetail extends JobSummary {
  simulationId: string;
  resultId: string | null;
  labJobId: string | null;
  progress: number | null;
  currentStep: string | null;
  errorMessage: string | null;
}

export interface JobEvent {
  eventId: string;
  type: string;
  message: string;
  createdAt: string;
}

export interface ResultSummary {
  resultId: string;
  jobId: string;
  status: ResultStatus;
  createdAt: string;
}

export interface ResultFileSummary {
  fileId: string;
  name: string;
  type: ResultFileType;
}

export interface ResultFieldSummary {
  fieldName: string;
  cachedFileCount: number;
  firstTimestep: number | null;
  lastTimestep: number | null;
  totalSizeBytes: number | null;
  catalogStatus: string;
}

export interface ResultDetail {
  resultId: string;
  simulationId: string;
  jobId: string;
  status: ResultStatus;
  completedAt: string | null;
  files: ResultFileSummary[];
  summary: Record<string, unknown> & {
    fields?: string[];
    fieldSummaries?: ResultFieldSummary[];
    jobStatus?: JobStatus;
    simulationStatus?: SimulationStatus;
  };
}

export interface ResultFieldsResponse {
  resultId: string;
  fields: string[];
  items: ResultFieldSummary[];
  totalFiles: number | null;
  totalSizeBytes: number | null;
  catalogStatus: string;
}

export interface ResultFieldFile {
  fileId: string;
  name: string;
  type: 'output';
  fieldName: string;
  timestep: number | null;
  sizeBytes: number | null;
}

export interface ResultFieldFilesResponse {
  resultId: string;
  fieldName: string;
  items: ResultFieldFile[];
  page: number;
  size: number;
  total: number;
  hasNext: boolean;
  catalogStatus: string;
}
