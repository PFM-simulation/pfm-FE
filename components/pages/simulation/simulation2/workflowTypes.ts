import type {
  JobEvent,
  JobStatus,
  SimulationParametersDto,
  SimulationStatus,
} from '@/lib/api/sharedTypes';
import type {
  ManualSimulationAlloyType,
  SimulationExecutionPreparation,
} from '@/lib/api/simulations';

export type {
  JobEvent,
  SimulationParametersDto,
  SimulationStatus,
} from '@/lib/api/sharedTypes';
export type {
  ManualSimulationAlloyType,
} from '@/lib/api/simulations';
export type VisualizationAvailability = 'checking' | 'available' | 'unavailable' | 'error';
export interface ResultAvailabilityRefresh {
  visualizableResultId: string | null;
  materialized: boolean;
  succeeded: boolean;
}
export type BackendAction = 'cancel-job' | 'open-viz';

export type VisualizationPreparationPhase =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'failed'
  | 'cancelled';

/** Result HTTP 조회와 direct VTK viewer 준비만 표현하는 UI 상태다. */
export interface VisualizationPreparationState {
  phase: VisualizationPreparationPhase;
  resultId: string | null;
  startedAt: number | null;
  lastCheckedAt: number | null;
  lastError: string | null;
}

export type DirectVisualizationStatus = 'active';

export interface ChatMessage {
  analysisEvidence?: import('@/lib/api/analysisEvidence').AnalysisEvidenceReceipt;
  parameterEvidence?: import('@/lib/api/parameterEvidence').ParameterEvidenceReceipt;
  researchEvidence?: import('@/lib/api/researchEvidence').ResearchEvidenceReceipt;
  researchDraftReview?: import('@/lib/api/researchDraftReview').ResearchDraftReviewReceipt;
  researchDraftReviewRequest?: import('@/lib/api/researchDraftReview').ResearchDraftReviewRequest;
  /** Local failed-send context; never inferred from saved assistant prose. */
  referenceSelection?: import('@/lib/api/parameterEvidence').ReferenceSelection;
  researchSelection?: import('@/lib/api/researchInputs').ResearchSelection;
  id?: string;
  clientId?: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  /** Client-to-API transport state. A persisted API message is always sent. */
  deliveryStatus?: 'sending' | 'sent' | 'failed';
  deliveryError?: string;
  deliveryFailureKind?: 'not_submitted';
  /** API-owned LLM worker lifecycle, independent from transport delivery. */
  processingStatus?: 'pending' | 'completed' | 'failed';
  processingTimedOut?: boolean;
  assistantResponseMissing?: boolean;
  images?: import('@/lib/api/chatImages').ChatImage[];
}

export type WorkflowStage =
  | 'idle'
  | 'chatting'
  | 'draft'
  | 'submitting'
  | 'queued'
  | 'running'
  | 'pausing'
  | 'paused'
  | 'resuming'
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
  actualInputName: string | null;
  parameterLabel: string | null;
  parameterName: string;
  occurrence: number;
  value: string | null;
}

export interface EditableSimulationParameters {
  thermalProfile?: import('@/lib/thermalProfile').ThermalProfile | null;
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
  executionPreparation?: SimulationExecutionPreparation | null;
  chatSessionId: string | null;
  simulationId: string | null;
  simulationTitle: string | null;
  simulationStatus: SimulationStatus | null;
  jobId: string | null;
  jobStatus: JobStatus | null;
  /** 취소 요청은 완료 전까지 별도 transient 상태로 유지한다. */
  cancelRequested: boolean;
  /** 준비 중이거나 렌더링 중인 VTK viewer의 Result identity. 가용 Result/Explorer 선택과 분리한다. */
  visualizationResultId: string | null;
  visualizableResultId: string | null;
  visualizationAvailability: VisualizationAvailability;
  visualizationStatus: DirectVisualizationStatus | null;
  stage: WorkflowStage;
  progress: number;
  currentStep: string;
  error: string | null;
  errorDetails: WorkflowErrorDetails | null;
  events: JobEvent[];
  fieldsAvailable: string[];
  inputFileContent: string | null;
  parameters: WorkflowParameters;
  isExecutable: boolean;
  missingFields: string[];
  warnings: SimulationWarning[];
}

export interface JobMonitorToken {
  jobId: string;
  simulationId: string;
  generation: number;
}
