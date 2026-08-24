import { apiRequest } from '../apiClient';
import {
  encodePathSegment,
  withQuery,
  type BinaryDownload,
} from './http';
import {
  cancelJob as cancelJobApi,
  type CancelJobResponse,
} from './jobs';
import {
  downloadResultFile as downloadResultFileApi,
  getResult as getResultApi,
  type ListResultFieldFilesParams,
  listResultFieldFiles as listResultFieldFilesApi,
  listResultFields as listResultFieldsApi,
  listSimulationResults as listSimulationResultsApi,
} from './results';
import type {
  InputPreview,
  SimulationDetail,
} from './simulations';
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
} from './visualizations';
import type {
  Composition,
  JobDetail,
  JobEvent,
  JobStatus,
  JobSummary,
  ResultDetail,
  ResultFieldFile,
  ResultFieldFilesResponse,
  ResultFieldsResponse,
  ResultFieldSummary,
  ResultFileSummary,
  ResultFileType,
  ResultStatus,
  ResultSummary,
  SimulationCompositionDto,
  SimulationStatus,
  SimulationWarning,
  SyncOption as SharedSyncOption,
  VisualizationStatus,
} from './sharedTypes';

export type {
  Composition,
  InputPreview,
  JobDetail,
  JobEvent,
  JobStatus,
  JobSummary,
  ListResultFieldFilesParams,
  ResultDetail,
  ResultFieldFile,
  ResultFieldFilesResponse,
  ResultFieldsResponse,
  ResultFieldSummary,
  ResultFileSummary,
  ResultFileType,
  ResultStatus,
  ResultSummary,
  SimulationCompositionDto,
  SimulationDetail,
  SimulationStatus,
  SimulationWarning,
  VisualizationStatus,
};

export type AccountRequestStatus = 'pending' | 'approved' | 'rejected';
export type UserRole = 'user' | 'admin' | 'kmu_cmsl';
export type UserStatus = 'active' | 'inactive';
export type SyncOption = Required<Pick<SharedSyncOption, 'sync'>>;

export interface CurrentAccount {
  userId: string;
  loginId: string;
  name: string;
  organization?: string | null;
  role: UserRole;
  status: UserStatus;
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
  // email 관련 필드는 이메일 인증 전이면 null 이다.
  email: string | null;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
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

export type SystemServiceState = 'up' | 'down';

export interface SystemHealthResponse {
  /** 전체 상태 요약. 현재 백엔드는 `degraded` 고정값을 반환한다. */
  status: string;
  services: {
    api: SystemServiceState;
    ai: SystemServiceState;
    lab: SystemServiceState;
    storage: SystemServiceState;
  };
  timestamp: string;
}

export interface SystemReadyResponse {
  ready: boolean;
  services: {
    ai: boolean;
    lab: boolean;
    storage: boolean;
  };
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
  root: ['pfm', 'v2'] as const,
  systemHealth: () => ['pfm', 'v2', 'system', 'health'] as const,
  systemReady: () => ['pfm', 'v2', 'system', 'ready'] as const,
  accountRequestsRoot: () => ['pfm', 'v2', 'accountRequests'] as const,
  accountRequests: (params: ListAdminAccountRequestsParams = {}) =>
    ['pfm', 'v2', 'accountRequests', 'list', params] as const,
  users: () => ['pfm', 'v2', 'users', 'list'] as const,
  simulationsRoot: () => ['pfm', 'v2', 'simulations'] as const,
  simulationsListRoot: () => ['pfm', 'v2', 'simulations', 'list'] as const,
  simulations: (params: ListAdminSimulationsParams = {}) =>
    ['pfm', 'v2', 'simulations', 'list', params] as const,
  simulationDetail: (simulationId: string) =>
    ['pfm', 'v2', 'simulations', simulationId, 'detail'] as const,
  jobsRoot: () => ['pfm', 'v2', 'jobs'] as const,
  jobs: (simulationId: string, options?: SyncOption) => {
    void options;
    return ['pfm', 'v2', 'jobs', 'bySimulation', simulationId] as const;
  },
  job: (jobId: string) => ['pfm', 'v2', 'jobs', jobId] as const,
  jobDetail: (jobId: string, options?: SyncOption) => {
    void options;
    return ['pfm', 'v2', 'jobs', jobId, 'detail'] as const;
  },
  jobEvents: (jobId: string, options?: SyncOption) => {
    void options;
    return ['pfm', 'v2', 'jobs', jobId, 'events'] as const;
  },
  resultsRoot: () => ['pfm', 'v2', 'results'] as const,
  simulationResults: (simulationId: string) =>
    ['pfm', 'v2', 'results', 'bySimulation', simulationId] as const,
  resultDetail: (resultId: string) =>
    ['pfm', 'v2', 'results', resultId, 'detail'] as const,
  resultFields: (resultId: string) =>
    ['pfm', 'v2', 'results', resultId, 'fields'] as const,
  resultFieldFiles: (
    resultId: string,
    fieldName: string,
    params: ListResultFieldFilesParams = {},
  ) => ['pfm', 'v2', 'results', resultId, 'fields', fieldName, 'files', params] as const,
  visualizationsRoot: () => ['pfm', 'v2', 'visualizations'] as const,
  visualization: (visualizationId: string) =>
    ['pfm', 'v2', 'visualizations', visualizationId] as const,
  visualizationDetail: (visualizationId: string) =>
    ['pfm', 'v2', 'visualizations', visualizationId, 'detail'] as const,
  visualizationReadiness: (visualizationId: string) =>
    ['pfm', 'v2', 'visualizations', visualizationId, 'readiness'] as const,
  visualizationViewState: (visualizationId: string) =>
    ['pfm', 'v2', 'visualizations', visualizationId, 'viewState'] as const,
  visualizationLatest: (visualizationId: string) =>
    ['pfm', 'v2', 'visualizations', visualizationId, 'latest'] as const,
  visualizationTime: (visualizationId: string) =>
    ['pfm', 'v2', 'visualizations', visualizationId, 'time'] as const,
  visualizationExportManifest: (visualizationId: string, exportJobId: string) =>
    ['pfm', 'v2', 'visualizations', visualizationId, 'exports', exportJobId, 'manifest'] as const,
};

export function getCurrentAccount(): Promise<CurrentAccount> {
  return apiRequest<CurrentAccount>('/api/v1/auth/me');
}

/** 관리자 전용 시스템 상태 조회. 401/403 은 공통 error 계약으로 처리한다. */
export function getSystemHealth(): Promise<SystemHealthResponse> {
  return apiRequest<SystemHealthResponse>('/api/v1/system/health');
}

/** 관리자 전용 시스템 준비 상태 조회. */
export function getSystemReady(): Promise<SystemReadyResponse> {
  return apiRequest<SystemReadyResponse>('/api/v1/system/ready');
}

export function listAdminAccountRequests(
  params: ListAdminAccountRequestsParams = {},
): Promise<PaginatedResponse<AdminAccountRequest>> {
  return apiRequest<PaginatedResponse<AdminAccountRequest>>(
    withQuery('/api/v1/admin/account-requests', params),
  );
}

export function reviewAccountRequest(
  requestId: string,
  body: ReviewAccountRequestBody,
): Promise<ReviewAccountRequestResponse> {
  return apiRequest<ReviewAccountRequestResponse>(`/api/v1/admin/account-requests/${encodePathSegment(requestId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function listAdminUsers(): Promise<{ items: AdminUser[] }> {
  return apiRequest<{ items: AdminUser[] }>('/api/v1/admin/users');
}

export function updateAdminUser(
  userId: string,
  body: UpdateAdminUserBody,
): Promise<UpdateAdminUserResponse> {
  return apiRequest<UpdateAdminUserResponse>(`/api/v1/admin/users/${encodePathSegment(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function listAdminSimulations(
  params: ListAdminSimulationsParams = {},
): Promise<{ items: AdminSimulationSummary[] }> {
  return apiRequest<{ items: AdminSimulationSummary[] }>(
    withQuery('/api/v1/admin/simulations', params),
  );
}

export function getSimulation(simulationId: string): Promise<SimulationDetail> {
  return apiRequest<SimulationDetail>(`/api/v1/simulations/${encodePathSegment(simulationId)}`);
}

export function getSimulationInputPreview(simulationId: string): Promise<InputPreview> {
  return apiRequest<InputPreview>(`/api/v1/simulations/${encodePathSegment(simulationId)}/input-preview`);
}

export function listSimulationJobs(
  simulationId: string,
  options: SyncOption,
): Promise<{ items: JobSummary[] }> {
  return apiRequest<{ items: JobSummary[] }>(
    withQuery(`/api/v1/simulations/${encodePathSegment(simulationId)}/jobs`, options),
  );
}

export function getJob(jobId: string, options: SyncOption): Promise<JobDetail> {
  return apiRequest<JobDetail>(withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}`, options));
}

export function listJobEvents(
  jobId: string,
  options: SyncOption,
): Promise<{ items: JobEvent[] }> {
  return apiRequest<{ items: JobEvent[] }>(
    withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}/events`, options),
  );
}

export function cancelJob(jobId: string): Promise<CancelJobResponse> {
  return cancelJobApi(jobId);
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
