import { apiRequest } from '../apiClient';

export type SimulationStatus =
  | 'draft' | 'ready' | 'queued' | 'running' | 'completed' | 'failed';

export type JobStatus =
  | 'submitted' | 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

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

export interface JobSummary {
  jobId: string;
  status: JobStatus;
  submittedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface ResultSummary {
  resultId: string;
  jobId: string;
  status: 'completed' | 'failed';
  createdAt: string;
}

export interface ListSimulationsParams {
  status?: SimulationStatus;
  page?: number;
  size?: number;
}

export function listSimulations(
  params: ListSimulationsParams = {},
): Promise<{
  items: SimulationSummary[];
  page: number;
  size: number;
  total: number;
}> {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.page) qs.set('page', String(params.page));
  if (params.size) qs.set('size', String(params.size));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest(`/api/v1/simulations${suffix}`);
}

export function getSimulation(simulationId: string): Promise<SimulationDetail> {
  return apiRequest(`/api/v1/simulations/${simulationId}`);
}

export function listSimulationJobs(
  simulationId: string,
): Promise<{ items: JobSummary[] }> {
  return apiRequest(`/api/v1/simulations/${simulationId}/jobs`);
}

export function listSimulationResults(
  simulationId: string,
): Promise<{ items: ResultSummary[] }> {
  return apiRequest(`/api/v1/simulations/${simulationId}/results`);
}
