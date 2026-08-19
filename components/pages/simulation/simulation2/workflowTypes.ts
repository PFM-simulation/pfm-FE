import type {
  JobEvent,
  JobStatus,
  SimulationParametersDto,
  SimulationStatus,
  VisualizationStatus,
} from '@/lib/api/sharedTypes';
import type {
  ManualSimulationAlloyType,
} from '@/lib/api/simulations';

export type {
  JobEvent,
  SimulationParametersDto,
  SimulationStatus,
  VisualizationStatus,
} from '@/lib/api/sharedTypes';
export type {
  ManualSimulationAlloyType,
} from '@/lib/api/simulations';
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

export type WorkflowParameters = SimulationParametersDto;

/**
 * Presentation model for a canonical Lab parameter. API identity and nullable
 * label metadata are kept separate from the derived list label/ordinal used by
 * the editor UI.
 */
export interface EditableManualParameterValue {
  inputName: string;
  actualInputName: string;
  parameterLabel: string | null;
  parameterName: string;
  occurrence: number;
  value: string | null;
}

export interface EditableSimulationParameters {
  alloyType: ManualSimulationAlloyType | null;
  inputTemplate: string | null;
  inputTemplateVersion: string | null;
  parameterDictionaryVersion: string | null;
  parameters: EditableManualParameterValue[];
}

/** UI-only summary; the uploaded source document itself is never persisted. */
export interface SimulationInputPayloadImportViewModel {
  fileName: string;
  mappedParameterCount: number;
  parameterCount: number;
  unmappedInputNames: string[];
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
  /** 취소 요청은 완료 전까지 별도 transient 상태로 유지한다. */
  cancelRequested: boolean;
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
