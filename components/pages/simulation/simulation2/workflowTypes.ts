import type {
  Composition,
  JobEvent,
  JobStatus,
  SimulationParametersDto,
  SimulationStatus,
  VisualizationStatus,
} from '@/lib/api/sharedTypes';
import type { LabSimulationParameterKey } from '@/lib/api/labSimulationParameterCatalog';
import type {
  ManualSimulationAlloyType,
  ManualSimulationParameterValue,
} from '@/lib/api/simulations';

export type {
  JobEvent,
  SimulationParametersDto,
  SimulationStatus,
  VisualizationStatus,
} from '@/lib/api/sharedTypes';
export type VisualizationAvailability = 'checking' | 'available' | 'unavailable' | 'error';
export type BackendAction = 'cancel-job' | 'open-viz' | 'close-viz' | 'resync-viz';

export interface ChatMessage {
  id?: string;
  clientId?: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  deliveryStatus?: 'sending' | 'sent' | 'failed';
  deliveryError?: string;
}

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

export interface WorkflowParameters extends SimulationParametersDto {
  inputTemplate?: string;
  coolingRate?: number;
  dimension?: string;
  gridSize?: [number, number, number] | number[];
  mpiPartition?: unknown[];
}

export type ManualParameterValue =
  | string
  | number
  | boolean
  | null
  | ManualParameterValue[]
  | { [key: string]: ManualParameterValue };

export type LabSimulationParameterValues = Partial<
  Record<LabSimulationParameterKey, ManualParameterValue>
>;

export interface EditableSimulationParameters {
  alloySystem: string;
  inputTemplate: string;
  composition: Composition;
  gridSize: [number | null, number | null, number | null];
  coolingRate: number | null;
  dimension: string;
  simulationType: string;
  extraParameters: LabSimulationParameterValues;
  alloyType?: ManualSimulationAlloyType | null;
  inputTemplateVersion?: string | null;
  parameterDictionaryVersion?: string | null;
  runtimeParameters?: ManualSimulationParameterValue[];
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
  parameters: WorkflowParameters;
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
