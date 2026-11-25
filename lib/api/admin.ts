import { apiRequest } from '../apiClient';
import type { ApiRequestOptions } from '../apiClient';
import type { UserRole, UserStatus } from './accountTypes';
import {
  encodePathSegment,
  withQuery,
} from './http';
import {
  cancelJob as cancelJobApi,
  type CancelJobResponse,
} from './jobs';
import {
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
};

export type AccountRequestStatus = 'pending' | 'approved' | 'rejected';
export type { UserRole, UserStatus } from './accountTypes';
export type SyncOption = Required<Pick<SharedSyncOption, 'sync'>>;
type AdminReadRequestOptions = Partial<Pick<ApiRequestOptions, 'signal' | 'timeoutMs'>>;

export interface CurrentAccount {
  userId: string;
  loginId: string;
  name: string;
  organization: string | null;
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
  /** Saved node names across all Jobs; optional during rolling API upgrades. */
  mpiNodes?: string[];
  runningNodes: string[];
  createdAt: string;
  lastExecutedAt: string | null;
}

export interface ListAdminSimulationsParams {
  status?: SimulationStatus;
  userId?: string;
  page?: number;
  size?: number;
}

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
  requestOptions: AdminReadRequestOptions = {},
): Promise<{ items: AdminSimulationSummary[] }> {
  return apiRequest<{ items: AdminSimulationSummary[] }>(
    withQuery('/api/v1/admin/simulations', params),
    requestOptions,
  );
}

/** Finds the selected running Simulation in the administrator's paginated owner list. */
export async function getAdminSimulationRunningNodes(
  simulationId: string,
  ownerUserId: string,
  requestOptions: AdminReadRequestOptions = {},
): Promise<string[]> {
  const size = 100;
  for (let page = 1; ; page += 1) {
    const { items } = await listAdminSimulations(
      { status: 'running', userId: ownerUserId, page, size },
      requestOptions,
    );
    const simulation = items.find(item => item.simulationId === simulationId);
    if (simulation) return simulation.runningNodes;
    if (items.length < size) return [];
  }
}

export function getSimulation(
  simulationId: string,
  requestOptions: AdminReadRequestOptions = {},
): Promise<SimulationDetail> {
  return apiRequest<SimulationDetail>(
    `/api/v1/simulations/${encodePathSegment(simulationId)}`,
    requestOptions,
  );
}

export function getSimulationInputPreview(simulationId: string): Promise<InputPreview> {
  return apiRequest<InputPreview>(`/api/v1/simulations/${encodePathSegment(simulationId)}/input-preview`);
}

export function listSimulationJobs(
  simulationId: string,
  options: SyncOption,
  requestOptions: AdminReadRequestOptions = {},
): Promise<{ items: JobSummary[] }> {
  return apiRequest<{ items: JobSummary[] }>(
    withQuery(`/api/v1/simulations/${encodePathSegment(simulationId)}/jobs`, options),
    requestOptions,
  );
}

export function getJob(
  jobId: string,
  options: SyncOption,
  requestOptions: AdminReadRequestOptions = {},
): Promise<JobDetail> {
  return apiRequest<JobDetail>(
    withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}`, options),
    requestOptions,
  );
}

export function listJobEvents(
  jobId: string,
  options: SyncOption,
  requestOptions: AdminReadRequestOptions = {},
): Promise<{ items: JobEvent[] }> {
  return apiRequest<{ items: JobEvent[] }>(
    withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}/events`, options),
    requestOptions,
  );
}

export function cancelJob(jobId: string): Promise<CancelJobResponse> {
  return cancelJobApi(jobId);
}

export function listSimulationResults(
  simulationId: string,
  requestOptions: AdminReadRequestOptions = {},
): Promise<{ items: ResultSummary[] }> {
  return listSimulationResultsApi(simulationId, requestOptions);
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
