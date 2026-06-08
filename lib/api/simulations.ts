import { apiRequest } from '../apiClient';
import { encodePathSegment, withQuery } from './http';
import {
  listSimulationJobs as listSimulationJobsApi,
  submitSimulationJob as submitSimulationJobApi,
  type JobSummary,
  type SubmitSimulationJobBody,
  type SubmitSimulationJobResponse,
  type SyncOption,
} from './jobs';
import {
  listSimulationResults as listSimulationResultsApi,
  type ResultSummary,
} from './results';

export type SimulationStatus =
  | 'draft'
  | 'ready'
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed';

export interface Composition {
  solutes: Record<string, number>;
  solvent: string;
}

export interface SimulationSummary {
  simulationId: string;
  title: string;
  status: SimulationStatus;
  createdAt: string;
  updatedAt: string;
  lastExecutedAt: string | null;
}

export interface SimulationDetail {
  simulationId: string;
  title: string;
  status: SimulationStatus;
  chatSessionId: string | null;
  simulationType: string | null;
  alloySystem: string | null;
  composition: Composition | null;
  parameters: Record<string, unknown>;
  isExecutable: boolean;
  missingFields: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ListSimulationsParams {
  status?: SimulationStatus;
  page?: number;
  size?: number;
}

export interface ListSimulationsResponse {
  items: SimulationSummary[];
  page: number;
  size: number;
  total: number;
}

export interface CreateSimulationBody {
  title: string;
  chatSessionId?: string;
}

export interface UpdateSimulationBody {
  title?: string;
  parameters?: Record<string, unknown>;
}

export interface InputPreview {
  simulationId: string;
  filename: string;
  content: string;
  summary: string;
  generatedAt: string;
}

export type { JobSummary, ResultSummary, SubmitSimulationJobBody, SubmitSimulationJobResponse };

export function listSimulations(
  params: ListSimulationsParams = {},
): Promise<ListSimulationsResponse> {
  return apiRequest(withQuery('/api/v1/simulations', params));
}

export function createSimulation(body: CreateSimulationBody): Promise<SimulationDetail> {
  return apiRequest('/api/v1/simulations', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function getSimulation(simulationId: string): Promise<SimulationDetail> {
  return apiRequest(`/api/v1/simulations/${encodePathSegment(simulationId)}`);
}

export function updateSimulation(
  simulationId: string,
  body: UpdateSimulationBody,
): Promise<SimulationDetail> {
  return apiRequest(`/api/v1/simulations/${encodePathSegment(simulationId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function getSimulationInputPreview(simulationId: string): Promise<InputPreview> {
  return apiRequest(`/api/v1/simulations/${encodePathSegment(simulationId)}/input-preview`);
}

export function submitSimulationJob(
  simulationId: string,
  body: SubmitSimulationJobBody,
): Promise<SubmitSimulationJobResponse> {
  return submitSimulationJobApi(simulationId, body);
}

export function listSimulationJobs(
  simulationId: string,
  params: SyncOption = {},
): Promise<{ items: JobSummary[] }> {
  return listSimulationJobsApi(simulationId, params);
}

export function listSimulationResults(
  simulationId: string,
): Promise<{ items: ResultSummary[] }> {
  return listSimulationResultsApi(simulationId);
}
