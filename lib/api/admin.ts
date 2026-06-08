import { apiRequest } from '../apiClient';
import {
  encodePathSegment,
  withQuery,
  type BinaryDownload,
} from './http';
import {
  downloadResultFile as downloadResultFileApi,
  getResult as getResultApi,
  listResultFieldFiles as listResultFieldFilesApi,
  listResultFields as listResultFieldsApi,
  listSimulationResults as listSimulationResultsApi,
} from './results';
import {
  createVisualization as createVisualizationApi,
  deleteVisualization as deleteVisualizationApi,
  downloadVisualizationScreenshot as downloadVisualizationScreenshotApi,
  getVisualization as getVisualizationApi,
  updateVisualization as updateVisualizationApi,
  type CreateVisualizationBody as VisualizationCreateVisualizationBody,
  type CreateVisualizationResponse as VisualizationCreateVisualizationResponse,
  type DeleteVisualizationResponse,
  type UpdateVisualizationBody as VisualizationUpdateVisualizationBody,
  type UpdateVisualizationResponse as VisualizationUpdateVisualizationResponse,
  type VisualizationDetail as VisualizationDetailDto,
  type VisualizationScreenshotDownload as VisualizationScreenshotDownloadDto,
  type VisualizationScreenshotParams as VisualizationScreenshotParamsDto,
  type VisualizationStatus as VisualizationStatusDto,
} from './visualizations';

export { getFilenameFromContentDisposition } from './http';

export type AccountRequestStatus = 'pending' | 'approved' | 'rejected';
export type UserRole = 'user' | 'admin';
export type UserStatus = 'active' | 'inactive';
export type SimulationStatus = 'draft' | 'ready' | 'queued' | 'running' | 'completed' | 'failed';
export type JobStatus = 'submitted' | 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
export type ResultStatus = 'completed' | 'failed';
export type ResultFileType = 'input' | 'output' | 'log' | 'metadata' | 'image' | 'other';
export type VisualizationStatus = VisualizationStatusDto;

export interface CurrentAccount {
  userId: string;
  loginId: string;
  name: string;
  organization?: string | null;
  role: UserRole;
  status: UserStatus;
}

export interface SystemHealth {
  status: string;
  services: {
    api: string;
    ai: string;
    lab: string;
    storage: string;
  };
  timestamp: string;
}

export interface SystemReady {
  ready: boolean;
  services: {
    ai: boolean;
    lab: boolean;
    storage: boolean;
  };
}

export interface AdminAccountRequest {
  requestId: string;
  name: string;
  userId: string;
  organization?: string | null;
  purpose: string;
  status: AccountRequestStatus;
  requestedAt: string;
}

export interface ListAdminAccountRequestsParams {
  status?: AccountRequestStatus;
  page?: number;
  size?: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  size: number;
  total: number;
}

export interface ReviewAccountRequestBody {
  action: 'approve' | 'reject';
  role?: UserRole;
  reason?: string;
}

export interface ReviewAccountRequestResponse {
  requestId: string;
  status: AccountRequestStatus;
  reviewedAt: string;
  reviewedBy: string;
  createdUserId: string | null;
}

export interface AdminUser {
  userId: string;
  loginId: string;
  name: string;
  organization?: string | null;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
}

export interface UpdateAdminUserBody {
  role?: UserRole;
  status?: UserStatus;
}

export interface UpdateAdminUserResponse {
  userId: string;
  role: UserRole;
  status: UserStatus;
  updatedAt: string;
}

export interface AdminSimulationSummary {
  simulationId: string;
  title: string;
  owner: {
    userId: string;
    name: string;
  };
  status: SimulationStatus;
  createdAt: string;
  lastExecutedAt: string | null;
}

export interface ListAdminSimulationsParams {
  status?: SimulationStatus;
  userId?: string;
  page?: number;
  size?: number;
}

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

export interface InputPreview {
  simulationId: string;
  filename: string;
  content: string;
  summary: string;
  generatedAt: string;
}

export interface SyncOption {
  sync: boolean;
}

export interface JobSummary {
  jobId: string;
  status: JobStatus;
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

export interface ListResultFieldFilesParams {
  page?: number;
  size?: number;
  timestep?: number;
  fromTimestep?: number;
  toTimestep?: number;
  refresh?: boolean;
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

export type ResultFileDownload = BinaryDownload;

export type CreateVisualizationBody = VisualizationCreateVisualizationBody;
export type CreateVisualizationResponse = VisualizationCreateVisualizationResponse;
export type VisualizationDetail = VisualizationDetailDto;
export type UpdateVisualizationBody = VisualizationUpdateVisualizationBody;
export type UpdateVisualizationResponse = VisualizationUpdateVisualizationResponse;
export type CloseVisualizationResponse = DeleteVisualizationResponse;
export type VisualizationScreenshotParams = VisualizationScreenshotParamsDto;
export type VisualizationScreenshotDownload = VisualizationScreenshotDownloadDto;

export const buildAdminQueryKeys = {
  root: ['pfmAdmin'] as const,
  authMe: () => ['pfmAdmin', 'auth', 'me'] as const,
  systemHealth: () => ['pfmAdmin', 'system', 'health'] as const,
  systemReady: () => ['pfmAdmin', 'system', 'ready'] as const,
  accountRequests: (params: ListAdminAccountRequestsParams = {}) =>
    ['pfmAdmin', 'accountRequests', 'list', params] as const,
  users: () => ['pfmAdmin', 'users', 'list'] as const,
  simulations: (params: ListAdminSimulationsParams = {}) =>
    ['pfmAdmin', 'simulations', 'list', params] as const,
  simulationDetail: (simulationId: string) =>
    ['pfmAdmin', 'simulations', 'detail', simulationId] as const,
  jobs: (simulationId: string, options: SyncOption) =>
    ['pfmAdmin', 'jobs', 'list', simulationId, options] as const,
  jobDetail: (jobId: string, options: SyncOption) =>
    ['pfmAdmin', 'jobs', 'detail', jobId, options] as const,
  jobEvents: (jobId: string, options: SyncOption) =>
    ['pfmAdmin', 'jobs', 'events', jobId, options] as const,
  simulationResults: (simulationId: string) =>
    ['pfmAdmin', 'results', 'list', simulationId] as const,
  resultDetail: (resultId: string) =>
    ['pfmAdmin', 'results', 'detail', resultId] as const,
  resultFields: (resultId: string) =>
    ['pfmAdmin', 'results', 'fields', resultId] as const,
  resultFieldFiles: (
    resultId: string,
    fieldName: string,
    params: ListResultFieldFilesParams = {},
  ) => ['pfmAdmin', 'results', 'fieldFiles', resultId, fieldName, params] as const,
  visualizationDetail: (visualizationId: string) =>
    ['pfmAdmin', 'visualizations', 'detail', visualizationId] as const,
};

export function getCurrentAccount(): Promise<CurrentAccount> {
  return apiRequest('/api/v1/auth/me');
}

export function getSystemHealth(): Promise<SystemHealth> {
  return apiRequest('/api/v1/system/health');
}

export function getSystemReady(): Promise<SystemReady> {
  return apiRequest('/api/v1/system/ready');
}

export function listAdminAccountRequests(
  params: ListAdminAccountRequestsParams = {},
): Promise<PaginatedResponse<AdminAccountRequest>> {
  return apiRequest(withQuery('/api/v1/admin/account-requests', params));
}

export function reviewAccountRequest(
  requestId: string,
  body: ReviewAccountRequestBody,
): Promise<ReviewAccountRequestResponse> {
  return apiRequest(`/api/v1/admin/account-requests/${encodePathSegment(requestId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function listAdminUsers(): Promise<{ items: AdminUser[] }> {
  return apiRequest('/api/v1/admin/users');
}

export function updateAdminUser(
  userId: string,
  body: UpdateAdminUserBody,
): Promise<UpdateAdminUserResponse> {
  return apiRequest(`/api/v1/admin/users/${encodePathSegment(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function listAdminSimulations(
  params: ListAdminSimulationsParams = {},
): Promise<{ items: AdminSimulationSummary[] }> {
  return apiRequest(withQuery('/api/v1/admin/simulations', params));
}

export function getSimulation(simulationId: string): Promise<SimulationDetail> {
  return apiRequest(`/api/v1/simulations/${encodePathSegment(simulationId)}`);
}

export function getSimulationInputPreview(simulationId: string): Promise<InputPreview> {
  return apiRequest(`/api/v1/simulations/${encodePathSegment(simulationId)}/input-preview`);
}

export function listSimulationJobs(
  simulationId: string,
  options: SyncOption,
): Promise<{ items: JobSummary[] }> {
  return apiRequest(
    withQuery(`/api/v1/simulations/${encodePathSegment(simulationId)}/jobs`, options),
  );
}

export function getJob(jobId: string, options: SyncOption): Promise<JobDetail> {
  return apiRequest(withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}`, options));
}

export function listJobEvents(
  jobId: string,
  options: SyncOption,
): Promise<{ items: JobEvent[] }> {
  return apiRequest(withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}/events`, options));
}

export function cancelJob(jobId: string): Promise<{
  jobId: string;
  status: 'cancelled';
  cancelledAt: string;
}> {
  return apiRequest(`/api/v1/jobs/${encodePathSegment(jobId)}/cancel`, {
    method: 'POST',
  });
}

export function listSimulationResults(
  simulationId: string,
): Promise<{ items: ResultSummary[] }> {
  return listSimulationResultsApi(simulationId);
}

export function getResult(resultId: string): Promise<ResultDetail> {
  return getResultApi(resultId);
}

export function listResultFields(resultId: string): Promise<ResultFieldsResponse> {
  return listResultFieldsApi(resultId);
}

export function listResultFieldFiles(
  resultId: string,
  fieldName: string,
  params: ListResultFieldFilesParams = {},
): Promise<ResultFieldFilesResponse> {
  return listResultFieldFilesApi(resultId, fieldName, params);
}

export async function downloadResultFile(
  resultId: string,
  fileId: string,
  fallbackFilename = fileId,
): Promise<ResultFileDownload> {
  return downloadResultFileApi(resultId, fileId, fallbackFilename);
}

export function createVisualization(
  resultId: string,
  body: CreateVisualizationBody,
): Promise<CreateVisualizationResponse> {
  return createVisualizationApi(resultId, body);
}

export function getVisualization(visualizationId: string): Promise<VisualizationDetail> {
  return getVisualizationApi(visualizationId);
}

export function updateVisualization(
  visualizationId: string,
  body: UpdateVisualizationBody,
): Promise<UpdateVisualizationResponse> {
  return updateVisualizationApi(visualizationId, body);
}

export function closeVisualization(
  visualizationId: string,
): Promise<CloseVisualizationResponse> {
  return deleteVisualizationApi(visualizationId);
}

export async function getVisualizationScreenshot(
  visualizationId: string,
  params: VisualizationScreenshotParams = {},
): Promise<VisualizationScreenshotDownload> {
  return downloadVisualizationScreenshotApi(visualizationId, params);
}
