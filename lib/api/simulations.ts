import { apiRequest } from '../apiClient';
import { encodePathSegment, withQuery } from './http';
import {
  listSimulationJobs as listSimulationJobsApi,
  submitSimulationJob as submitSimulationJobApi,
  type SubmitSimulationJobBody,
  type SubmitSimulationJobResponse,
  type SyncOption,
} from './jobs';
import {
  listSimulationResults as listSimulationResultsApi,
} from './results';
import {
  normalizeLabSimulationParameterValues,
  sanitizeLabSimulationParameterValues,
} from './labSimulationParameterCatalog';
import type {
  JobSummary,
  ResultSummary,
  SimulationCompositionDto,
  SimulationParametersDto,
  SimulationStatus,
  SimulationWarning,
} from './sharedTypes';

export type {
  SimulationParametersDto,
  SimulationStatus,
  SimulationWarning,
} from './sharedTypes';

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
  composition: SimulationCompositionDto | null;
  parameters: SimulationParametersDto;
  isExecutable: boolean;
  missingFields: string[];
  warnings?: SimulationWarning[];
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

export const LAB_SIMULATION_PREVIEW_FILENAME = 'lab-simulation-request.json';

export interface UpdateSimulationBody {
  title?: string;
  parameters?: SimulationParametersDto | null;
}

type SimulationDetailResponseDto = Omit<SimulationDetail, 'parameters'> & {
  parameters?: unknown;
  [key: string]: unknown;
};

export interface InputPreview {
  simulationId: string;
  filename: string;
  content: string;
  summary: string;
  generatedAt: string;
}

export type { JobSummary, ResultSummary, SubmitSimulationJobBody, SubmitSimulationJobResponse };

function normalizeSimulationDetail(
  response: SimulationDetailResponseDto,
): SimulationDetail {
  return {
    ...response,
    parameters: normalizeLabSimulationParameterValues(
      response.parameters,
      response,
    ),
  };
}

export function listSimulations(
  params: ListSimulationsParams = {},
): Promise<ListSimulationsResponse> {
  return apiRequest<ListSimulationsResponse>(withQuery('/api/v1/simulations', params));
}

export async function createSimulation(body: CreateSimulationBody): Promise<SimulationDetail> {
  const response = await apiRequest<SimulationDetailResponseDto>('/api/v1/simulations', {
    method: 'POST',
    body: JSON.stringify({
      title: body.title,
      ...(body.chatSessionId !== undefined ? { chatSessionId: body.chatSessionId } : {}),
    }),
  });

  return normalizeSimulationDetail(response);
}

export async function getSimulation(simulationId: string): Promise<SimulationDetail> {
  const response = await apiRequest<SimulationDetailResponseDto>(
    `/api/v1/simulations/${encodePathSegment(simulationId)}`,
  );

  return normalizeSimulationDetail(response);
}

export async function updateSimulation(
  simulationId: string,
  body: UpdateSimulationBody,
): Promise<SimulationDetail> {
  const response = await apiRequest<SimulationDetailResponseDto>(
    `/api/v1/simulations/${encodePathSegment(simulationId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.parameters !== undefined
          ? { parameters: sanitizeLabSimulationParameterValues(body.parameters) }
          : {}),
      }),
    },
  );

  return normalizeSimulationDetail(response);
}

export function getSimulationInputPreview(simulationId: string): Promise<InputPreview> {
  return apiRequest<InputPreview>(`/api/v1/simulations/${encodePathSegment(simulationId)}/input-preview`);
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
