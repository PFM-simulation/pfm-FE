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
  parameters: Record<string, unknown>;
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function formatElementSymbol(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return `${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1).toLowerCase()}`;
}

function getAlloySystemElements(alloySystem?: string | null): string[] {
  if (!alloySystem) return [];

  return Array.from(
    new Set(
      alloySystem
        .match(/[A-Za-z]{1,2}/g)
        ?.map(formatElementSymbol)
        .filter(Boolean) ?? [],
    ),
  );
}

function inferSolventFromAlloySystem(
  alloySystem: string | null | undefined,
  solutes: Record<string, number>,
): string {
  const soluteKeys = new Set(Object.keys(solutes).map(formatElementSymbol));
  const elements = getAlloySystemElements(alloySystem);

  return elements.find(element => !soluteKeys.has(element)) ?? elements[0] ?? '';
}

export function normalizeSimulationCompositionDto(
  composition: SimulationCompositionDto | null | undefined,
  alloySystem?: string | null,
): Composition | null {
  if (!isRecord(composition)) return null;

  const solutes: Record<string, number> = {};
  const sourceSolutes = isRecord(composition.solutes)
    ? composition.solutes
    : composition;

  Object.entries(sourceSolutes).forEach(([key, value]) => {
    if (key === 'solvent') return;
    if (typeof value !== 'number' || !Number.isFinite(value)) return;

    const element = formatElementSymbol(key);
    if (element) solutes[element] = value;
  });

  const explicitSolvent =
    typeof composition.solvent === 'string'
      ? formatElementSymbol(composition.solvent)
      : '';
  const solvent = explicitSolvent || inferSolventFromAlloySystem(alloySystem, solutes);

  if (solvent && solutes[solvent] !== undefined) {
    delete solutes[solvent];
  }

  if (!solvent && Object.keys(solutes).length === 0) return null;

  return {
    solvent,
    solutes,
  };
}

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
