import type { JobStatus } from '@/lib/api/jobs';
import type { Composition } from '@/lib/api/simulations';

export type SimulationStatus = 'draft' | 'ready' | 'queued' | 'running' | 'completed' | 'failed';
export type VisualizationStatus = 'created' | 'active' | 'closed' | 'failed';
export type VisualizationAvailability = 'checking' | 'available' | 'unavailable' | 'error';
export type BackendAction = 'cancel-job' | 'open-viz' | 'close-viz' | 'resync-viz';

export type WorkflowStage =
  | 'idle'
  | 'chatting'
  | 'draft'
  | 'submitting'
  | 'queued'
  | 'running'
  | 'completed'
  | 'visualizing'
  | 'ready'
  | 'failed'
  | 'cancelled';

export interface JobEvent {
  eventId: string;
  type: string;
  message: string;
  createdAt: string;
}

export interface SimulationWarning {
  field?: string;
  message: string;
  reason?: string;
  from?: unknown;
  to?: unknown;
}

export interface WorkflowErrorDetails {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  status?: number;
}

export interface WorkflowState {
  chatSessionId: string | null;
  simulationId: string | null;
  simulationTitle: string | null;
  simulationStatus: SimulationStatus | null;
  jobId: string | null;
  jobStatus: JobStatus | null;
  resultId: string | null;
  visualizableResultId: string | null;
  visualizationAvailability: VisualizationAvailability;
  visualizationId: string | null;
  visualizationStatus: VisualizationStatus | null;
  viewerUrl: string | null;
  websocketUrl: string | null;
  trameSessionId: string | null;
  stage: WorkflowStage;
  progress: number;
  currentStep: string;
  error: string | null;
  errorDetails: WorkflowErrorDetails | null;
  events: JobEvent[];
  fieldsAvailable: string[];
  totalTimesteps: number;
  currentTimestep: number;
  inputFileContent: string | null;
  simulationType: string | null;
  alloySystem: string | null;
  composition: Composition | null;
  parameters: Record<string, any>;
  isExecutable: boolean;
  missingFields: string[];
  warnings: SimulationWarning[];
}

export interface JobMonitorStatusHint {
  status: JobStatus | null;
  currentStep: string | null;
  progress: number | null;
  errorMessage: string | null;
}

export interface JobMonitorToken {
  jobId: string;
  simulationId: string;
  generation: number;
}
