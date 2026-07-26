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
import type {
  Composition,
  JobSummary,
  ResultSummary,
  SimulationCompositionDto,
  SimulationParametersDto,
  SimulationStatus,
  SimulationWarning,
} from './sharedTypes';

export type {
  Composition,
  SimulationCompositionDto,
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
  chatSessionId?: string | null;
}

export const LAB_INPUT_TEMPLATE_GROUPS = {
  aluminum: [
    'alfemnsi_recycle',
    'alsi_dendritic',
    'alsi_eutectic',
    'benchmark_5comp',
  ],
  ndfeb: [
    '3d_surface_nucleation',
    'spot_nucleation',
    'surface_nucleation',
  ],
} as const;

export type LabInputTemplate =
  (typeof LAB_INPUT_TEMPLATE_GROUPS)[keyof typeof LAB_INPUT_TEMPLATE_GROUPS][number];

export const LAB_INPUT_TEMPLATES = Object.values(LAB_INPUT_TEMPLATE_GROUPS).flat();

export const LAB_SIMULATION_PREVIEW_FILENAME = 'lab-simulation-request.json';

export function isLabInputTemplate(value: unknown): value is LabInputTemplate {
  return typeof value === 'string'
    && (LAB_INPUT_TEMPLATES as readonly string[]).includes(value);
}

export interface UpdateSimulationBody {
  title?: string;
  /** Legacy chat/LLM draft contract. Manual Lab snapshots use PUT /parameters. */
  parameters?: SimulationParametersDto;
}

export type ManualSimulationAlloyType = 'aluminum' | 'ndfeb';

export interface ManualSimulationParameterValue {
  parameterName: string;
  occurrence: number;
  value: string | null;
}

export interface SimulationParameterDictionaryMapping {
  /** Lab trace metadata only. This field must never be sent in the manual PUT body. */
  inputName: string;
  parameterName: string;
  occurrence: number;
  mappingSource: 'document' | 'indexed_template_extension';
}

export interface SimulationParameterDictionary {
  dictionaryVersion: string;
  sourceDocument: string;
  parameterCount: number;
  mappings: SimulationParameterDictionaryMapping[];
  requestPayload: {
    parameterDictionaryVersion: string;
    parameters: ManualSimulationParameterValue[];
  };
  unmappedInputNames: string[];
}

export interface SimulationInputTemplateSummary {
  inputTemplate: string;
  alloyType: ManualSimulationAlloyType;
}

export interface SimulationInputTemplateList {
  templateCount: number;
  templates: SimulationInputTemplateSummary[];
}

export interface SimulationInputTemplateDetail {
  inputTemplate: string;
  alloyType: ManualSimulationAlloyType;
  dictionaryVersion: string;
  inputTemplateVersion: string;
  parameterCount: number;
  requestPayload: {
    simulationName: null;
    alloyType: ManualSimulationAlloyType;
    inputTemplate: string;
    inputTemplateVersion: string | null;
    parameterDictionaryVersion: string;
    parameters: ManualSimulationParameterValue[];
    mpiNodes: string[];
  };
  unmappedInputNames: string[];
}

export interface ReplaceManualSimulationParametersBody {
  alloyType: ManualSimulationAlloyType;
  inputTemplate: string;
  inputTemplateVersion?: string | null;
  parameterDictionaryVersion: string;
  parameters: ManualSimulationParameterValue[];
}

export interface ManualSimulationParametersSnapshot {
  contract: 'lab_parameter_dictionary_v1';
  alloyType: ManualSimulationAlloyType;
  inputTemplate: string;
  inputTemplateVersion: string | null;
  parameterDictionaryVersion: string;
  parameters: ManualSimulationParameterValue[];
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
  return apiRequest<ListSimulationsResponse>(withQuery('/api/v1/simulations', params));
}

export function createSimulation(body: CreateSimulationBody): Promise<SimulationDetail> {
  return apiRequest<SimulationDetail>('/api/v1/simulations', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function getSimulation(simulationId: string): Promise<SimulationDetail> {
  return apiRequest<SimulationDetail>(`/api/v1/simulations/${encodePathSegment(simulationId)}`);
}

export function updateSimulation(
  simulationId: string,
  body: UpdateSimulationBody,
): Promise<SimulationDetail> {
  return apiRequest<SimulationDetail>(`/api/v1/simulations/${encodePathSegment(simulationId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function getSimulationParameterDictionary(): Promise<SimulationParameterDictionary> {
  return apiRequest<SimulationParameterDictionary>('/api/v1/simulation-parameter-dictionary');
}

export function listSimulationInputTemplates(): Promise<SimulationInputTemplateList> {
  return apiRequest<SimulationInputTemplateList>('/api/v1/simulation-input-templates');
}

export function getSimulationInputTemplate(
  inputTemplate: string,
): Promise<SimulationInputTemplateDetail> {
  return apiRequest<SimulationInputTemplateDetail>(
    `/api/v1/simulation-input-templates/${encodePathSegment(inputTemplate)}`,
  );
}

export function replaceManualSimulationParameters(
  simulationId: string,
  body: ReplaceManualSimulationParametersBody,
): Promise<SimulationDetail> {
  return apiRequest<SimulationDetail>(
    `/api/v1/simulations/${encodePathSegment(simulationId)}/parameters`,
    {
      method: 'PUT',
      body: JSON.stringify({
        alloyType: body.alloyType,
        inputTemplate: body.inputTemplate,
        ...(body.inputTemplateVersion !== undefined
          ? { inputTemplateVersion: body.inputTemplateVersion }
          : {}),
        parameterDictionaryVersion: body.parameterDictionaryVersion,
        parameters: body.parameters.map(parameter => ({
          parameterName: parameter.parameterName,
          occurrence: parameter.occurrence,
          value: parameter.value,
        })),
      }),
    },
  );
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
